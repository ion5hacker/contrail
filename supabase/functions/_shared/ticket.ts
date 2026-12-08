// Общая схема распознанного билета: клиент (Vite) и Edge Function (Deno, zod через deno.json).
import { z } from "zod";

const str = z.string().nullable();
const conf = z.number().min(0).max(1);

export const CABIN_VALUES = ["economy", "premium", "business", "first"] as const;

export const segmentSchema = z.object({
  dep_iata: str.describe("IATA-код аэропорта вылета, 3 буквы"),
  arr_iata: str.describe("IATA-код аэропорта прилёта, 3 буквы"),
  dep_date: str.describe("Местная дата вылета YYYY-MM-DD"),
  dep_time: str.describe("Местное время вылета HH:MM (24ч)"),
  arr_date: str.describe("Местная дата прилёта YYYY-MM-DD"),
  arr_time: str.describe("Местное время прилёта HH:MM (24ч)"),
  marketing_airline: str.describe("IATA-код авиакомпании, продающей рейс (2 символа)"),
  marketing_flight_no: str.describe("Номер рейса без кода авиакомпании, напр. 260"),
  operating_airline: str.describe("IATA-код фактического перевозчика, если отличается"),
  operating_flight_no: str,
  cabin: z.enum(CABIN_VALUES).nullable(),
  fare_class: str.describe("Буква класса бронирования, напр. Y"),
  seat: str,
  aircraft: str,
  confidence: z
    .object({
      dep_iata: conf,
      arr_iata: conf,
      dep_date: conf,
      dep_time: conf,
      arr_time: conf,
      flight_no: conf,
    })
    .describe("Уверенность 0–1 в ключевых полях"),
});

export const passengerSchema = z.object({
  name: z.string().describe("Имя как в билете, напр. IVANOV/IVAN MR"),
  ticket_number: str,
});

export const bookingSchema = z.object({
  pnr: str.describe("Код бронирования, 5–6 символов"),
  issuing_airline: str.describe("IATA-код авиакомпании, выписавшей билет"),
  booked_at: str.describe("Дата выписки YYYY-MM-DD"),
  currency: str,
  total_price: z.number().nullable(),
  passengers: z.array(passengerSchema),
  segments: z.array(segmentSchema),
});

export const parsedTicketSchema = z.object({ bookings: z.array(bookingSchema) });

export type ParsedSegment = z.infer<typeof segmentSchema>;
export type ParsedPassenger = z.infer<typeof passengerSchema>;
export type ParsedBooking = z.infer<typeof bookingSchema>;
export type ParsedTicket = z.infer<typeof parsedTicketSchema>;
export type ConfidenceKey = keyof ParsedSegment["confidence"];

/** JSON Schema для structured output Gemini. */
export function ticketJsonSchema(): Record<string, unknown> {
  const s = z.toJSONSchema(parsedTicketSchema, { target: "draft-7" }) as Record<string, unknown>;
  delete s.$schema;
  return s;
}

/** Ответ функции parse-ticket. */
export type ParseResponse =
  | { ok: true; ticket: ParsedTicket; model: string }
  | { ok: false; error: "unauthorized" | "limit" | "quota" | "bad_input" | "failed" | "disabled" };

// ===== нормализация (общая для ИИ и эвристики) =====
const up = (s: unknown) => (typeof s === "string" ? s.normalize("NFKC").trim().toUpperCase() : "");
const pick = (s: string, re: RegExp) => (re.test(s) ? s : null);

export function normDate(s: unknown): string | null {
  const v = up(s);
  const m = /^(\d{4})-(\d{1,2})-(\d{1,2})/.exec(v);
  if (!m) return null;
  const [y, mo, d] = [Number(m[1]), Number(m[2]), Number(m[3])];
  if (mo < 1 || mo > 12 || d < 1 || d > 31 || y < 1950 || y > 2100) return null;
  return `${m[1]}-${String(mo).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
}

export function normTime(s: unknown): string | null {
  const m = /^(\d{1,2})[:.：]?(\d{2})/.exec(up(s));
  if (!m) return null;
  const h = Number(m[1]);
  const mi = Number(m[2]);
  if (h > 23 || mi > 59) return null;
  return `${String(h).padStart(2, "0")}:${m[2]}`;
}

const airline = (s: unknown) => pick(up(s), /^[A-Z0-9]{2}$/);

/** «SU0260» / «0260» / «SU 260» → «260»; авиакомпания берётся из префикса, если есть. */
export function splitFlightNo(
  no: unknown,
  carrier: unknown,
): { airline: string | null; no: string | null } {
  const v = up(no).replace(/\s|-/g, "");
  const m = /^([A-Z][A-Z0-9]|[0-9][A-Z])?(\d{1,4}[A-Z]?)$/.exec(v);
  const al = (m?.[1] && !airline(carrier) ? m[1] : null) ?? airline(carrier);
  const n = m?.[2]?.replace(/^0+(?=\d)/, "") ?? null;
  return { airline: al, no: n && /^\d{1,4}[A-Z]?$/.test(n) ? n : null };
}

const clamp = (n: unknown, fallback: number) =>
  typeof n === "number" && Number.isFinite(n) ? Math.min(1, Math.max(0, n)) : fallback;

const text = (s: unknown, max: number) =>
  typeof s === "string" && s.trim() ? s.trim().slice(0, max) : null;

function normSegment(raw: unknown): ParsedSegment | null {
  if (!raw || typeof raw !== "object") return null;
  const s = raw as Record<string, unknown>;
  const c = (s.confidence ?? {}) as Record<string, unknown>;
  const mk = splitFlightNo(s.marketing_flight_no, s.marketing_airline);
  const op = splitFlightNo(s.operating_flight_no, s.operating_airline);
  const iata = (v: unknown) => pick(up(v), /^[A-Z]{3}$/);
  const cabin = (CABIN_VALUES as readonly string[]).includes(String(s.cabin))
    ? (s.cabin as ParsedSegment["cabin"])
    : null;
  const seg: ParsedSegment = {
    dep_iata: iata(s.dep_iata),
    arr_iata: iata(s.arr_iata),
    dep_date: normDate(s.dep_date),
    dep_time: normTime(s.dep_time),
    arr_date: normDate(s.arr_date),
    arr_time: normTime(s.arr_time),
    marketing_airline: mk.airline,
    marketing_flight_no: mk.no,
    operating_airline: op.airline,
    operating_flight_no: op.no,
    cabin,
    fare_class: pick(up(s.fare_class), /^[A-Z]$/),
    seat: pick(up(s.seat).replace(/^0+/, ""), /^\d{1,3}[A-K]$/),
    aircraft: text(s.aircraft, 40),
    confidence: {
      dep_iata: clamp(c.dep_iata, 0.5),
      arr_iata: clamp(c.arr_iata, 0.5),
      dep_date: clamp(c.dep_date, 0.5),
      dep_time: clamp(c.dep_time, 0.5),
      arr_time: clamp(c.arr_time, 0.5),
      flight_no: clamp(c.flight_no, 0.5),
    },
  };
  // Пустые поля — нулевая уверенность.
  if (!seg.dep_iata) seg.confidence.dep_iata = 0;
  if (!seg.arr_iata) seg.confidence.arr_iata = 0;
  if (!seg.dep_date) seg.confidence.dep_date = 0;
  if (!seg.dep_time) seg.confidence.dep_time = 0;
  if (!seg.arr_time) seg.confidence.arr_time = 0;
  if (!seg.marketing_flight_no || !seg.marketing_airline) seg.confidence.flight_no = 0;
  if (!seg.dep_iata && !seg.arr_iata && !seg.marketing_flight_no) return null;
  return seg;
}

/** Приводит ответ ИИ или эвристики к строгому виду; null — если нет ни одного сегмента. */
export function normalizeTicket(raw: unknown): ParsedTicket | null {
  const bookings = (raw as { bookings?: unknown } | null)?.bookings;
  if (!Array.isArray(bookings)) return null;
  const out: ParsedBooking[] = [];
  for (const b of bookings) {
    if (!b || typeof b !== "object") continue;
    const r = b as Record<string, unknown>;
    const segments = (Array.isArray(r.segments) ? r.segments : [])
      .map(normSegment)
      .filter((x): x is ParsedSegment => x !== null);
    if (!segments.length) continue;
    const passengers = (Array.isArray(r.passengers) ? r.passengers : [])
      .map((p) => p as Record<string, unknown>)
      .map((p) => ({
        name: text(p?.name, 80) ?? "",
        ticket_number: pick(up(p?.ticket_number).replace(/[\s-]/g, ""), /^\d{13}$/),
      }))
      .filter((p) => p.name);
    const price = typeof r.total_price === "number" && r.total_price >= 0 ? r.total_price : null;
    out.push({
      pnr: pick(up(r.pnr), /^[A-Z0-9]{5,8}$/),
      issuing_airline: airline(r.issuing_airline),
      booked_at: normDate(r.booked_at),
      currency: pick(up(r.currency), /^[A-Z]{3}$/),
      total_price: price,
      passengers,
      segments,
    });
  }
  return out.length ? { bookings: out } : null;
}
