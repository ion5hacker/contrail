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
