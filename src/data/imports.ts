// Импорт билетов: проверка дубля документа, загрузка PDF, распознавание, атомарное сохранение.
import type { ParseResponse } from "../../supabase/functions/_shared/ticket";
import { normalizeName } from "./companions";
import type { Json } from "./database.types";
import { db, must } from "./db";
import type { FlightInput } from "./flights";

export async function findDocument(sha256: string): Promise<{ id: string } | null> {
  return must(await db().from("documents").select("id").eq("sha256", sha256).maybeSingle()) as {
    id: string;
  } | null;
}

/** Загружает PDF в приватный бакет: {user_id}/{sha256}.pdf. */
export async function uploadTicket(sha256: string, file: Blob): Promise<string> {
  const { data: u } = await db().auth.getUser();
  if (!u.user) throw new Error("not signed in");
  const path = `${u.user.id}/${sha256}.pdf`;
  const { error } = await db()
    .storage.from("tickets")
    .upload(path, file, { upsert: true, contentType: "application/pdf" });
  if (error) throw error;
  return path;
}

/** Вызов Edge Function parse-ticket. Ошибка сети/функции → { ok: false }. */
export async function parseTicket(
  input: { text: string } | { pdfBase64: string },
): Promise<ParseResponse> {
  const { data, error } = await db().functions.invoke<ParseResponse>("parse-ticket", {
    body: input,
  });
  if (data && typeof data === "object" && "ok" in data) return data;
  // Тело ответа с ошибкой (429/502…) — в error.context.
  const ctx = (error as { context?: Response } | null)?.context;
  if (ctx && typeof ctx.json === "function") {
    const body = (await ctx.json().catch(() => null)) as ParseResponse | null;
    if (body && "ok" in body) return body;
  }
  return { ok: false, error: "failed" };
}

export type ImportFlight = {
  action: "new" | "merge";
  existingId: string | null;
  input: FlightInput;
  companions: string[];
};

export type ImportPayload = {
  document: {
    storage_path: string;
    original_name: string;
    sha256: string;
    parser: "ai" | "heuristic" | "manual";
    raw_json: unknown;
  } | null;
  booking: {
    pnr: string | null;
    ticket_numbers: string[];
    issuing_airline: string | null;
    booked_at: string | null;
  };
  newCompanions: { key: string; name: string }[];
  flights: ImportFlight[];
};

/** Одна транзакция в Postgres (RPC import_booking). Возвращает id рейсов. */
export async function importBooking(p: ImportPayload): Promise<string[]> {
  const payload = {
    document: p.document,
    booking: p.booking,
    new_companions: p.newCompanions.map((c) => ({
      key: c.key,
      name: c.name,
      name_normalized: normalizeName(c.name),
    })),
    flights: p.flights.map((f) => ({
      action: f.action,
      existing_id: f.existingId,
      input: f.input,
      companions: f.companions,
    })),
  };
  return must(await db().rpc("import_booking", { p: payload as unknown as Json }));
}
