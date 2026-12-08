// Edge Function parse-ticket: JWT → дневной лимит → Gemini (structured output) → нормализация.
import { createClient } from "@supabase/supabase-js";
import { normalizeTicket, type ParseResponse, ticketJsonSchema } from "../_shared/ticket.ts";
import { SYSTEM_PROMPT } from "./prompt.ts";

const DAILY_LIMIT = 30;
const MAX_TEXT = 60_000;
const MAX_PDF_B64 = 14_000_000; // ≈10 МБ
const KEY = Deno.env.get("GEMINI_API_KEY") ?? "";
const MODELS = [
  Deno.env.get("GEMINI_MODEL"),
  Deno.env.get("GEMINI_FALLBACK_MODEL"),
  "gemini-flash-latest",
  "gemini-flash-lite-latest",
].filter((m, i, a): m is string => !!m && a.indexOf(m) === i);

const cors = {
  "Access-Control-Allow-Origin": "*",
  "Access-Control-Allow-Headers": "authorization, x-client-info, apikey, content-type",
  "Access-Control-Allow-Methods": "POST, OPTIONS",
};
const reply = (body: ParseResponse, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...cors, "Content-Type": "application/json" },
  });

type Input = { text?: unknown; pdfBase64?: unknown };

async function callGemini(model: string, input: { text?: string; pdf?: string }) {
  const parts = input.pdf
    ? [
        { inline_data: { mime_type: "application/pdf", data: input.pdf } },
        { text: "Extract all bookings from this document." },
      ]
    : [{ text: `Extract all bookings from this document:\n\n${input.text}` }];
  const res = await fetch(
    `https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": KEY },
      body: JSON.stringify({
        systemInstruction: { parts: [{ text: SYSTEM_PROMPT }] },
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature: 0,
          responseMimeType: "application/json",
          responseJsonSchema: ticketJsonSchema(),
        },
      }),
      signal: AbortSignal.timeout(50_000),
    },
  );
  if (!res.ok) return { status: res.status, detail: (await res.text()).slice(0, 300) };
  const data = await res.json();
  const out: string =
    data?.candidates?.[0]?.content?.parts?.map((p: { text?: string }) => p.text ?? "").join("") ??
    "";
  try {
    return { status: 200, json: JSON.parse(out) as unknown };
  } catch {
    return { status: 502, detail: "bad json" };
  }
}

Deno.serve(async (req) => {
  if (req.method === "OPTIONS") return new Response("ok", { headers: cors });
  if (req.method !== "POST") return reply({ ok: false, error: "bad_input" }, 405);

  const auth = req.headers.get("Authorization") ?? "";
  const sb = createClient(
    Deno.env.get("SUPABASE_URL") ?? "",
    req.headers.get("apikey") || (Deno.env.get("SUPABASE_ANON_KEY") ?? ""),
    { global: { headers: { Authorization: auth } }, auth: { persistSession: false } },
  );
  const { data: u } = await sb.auth.getUser(auth.replace(/^Bearer\s+/i, ""));
  if (!u.user) return reply({ ok: false, error: "unauthorized" }, 401);
  if (!KEY) return reply({ ok: false, error: "disabled" }, 503);

  let body: Input;
  try {
    body = (await req.json()) as Input;
  } catch {
    return reply({ ok: false, error: "bad_input" }, 400);
  }
  const text = typeof body.text === "string" ? body.text.slice(0, MAX_TEXT).trim() : "";
  const pdf = typeof body.pdfBase64 === "string" ? body.pdfBase64 : "";
  if ((!text && !pdf) || pdf.length > MAX_PDF_B64)
    return reply({ ok: false, error: "bad_input" }, 400);

  const { data: allowed } = await sb.rpc("bump_parse_usage", { max_per_day: DAILY_LIMIT });
  if (allowed !== true) return reply({ ok: false, error: "limit" }, 429);

  let quota = false;
  for (const model of MODELS) {
    const r = await callGemini(model, text ? { text } : { pdf }).catch((e) => ({
      status: 0,
      detail: String(e),
    }));
    if ("json" in r) {
      const ticket = normalizeTicket(r.json);
      if (ticket) return reply({ ok: true, ticket, model });
      return reply({ ok: false, error: "failed" }, 422);
    }
    console.warn(`gemini ${model}: ${r.status} ${r.detail}`);
    if (r.status === 429) quota = true;
    // 429 (квота), 404 (нет модели), 5xx/таймаут — пробуем следующую модель; 400 — нет смысла.
    if (r.status === 400 || r.status === 403) break;
  }
  return reply({ ok: false, error: quota ? "quota" : "failed" }, 502);
});
