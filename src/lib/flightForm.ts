// Форма перелёта: значения-строки → проверка Zod → FlightInput для БД.
import { z } from "zod";
import type { Flight, FlightInput } from "../data/flights";
import { CABINS, MILES, STATUSES } from "./flights";
import { flightMinutes, haversineKm } from "./geo";
import type { Airport } from "./reference";

/** Ключи сообщений об ошибках (переводятся в UI). */
export type FormErr =
  | "errRequired"
  | "errAirport"
  | "errSameAirport"
  | "errAirline"
  | "errFlightNo"
  | "errArrBeforeDep"
  | "errNumber";

const iata = z.string().regex(/^[A-Z]{3}$/, "errAirport");
const opt = (s: z.ZodString) => z.union([z.literal(""), s]);

export const flightSchema = z
  .object({
    dep: iata,
    arr: iata,
    depDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "errRequired"),
    depTime: z.string().regex(/^\d{2}:\d{2}$/, "errRequired"),
    arrDate: opt(z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "errRequired")),
    arrTime: opt(z.string().regex(/^\d{2}:\d{2}$/, "errRequired")),
    airline: z.string().regex(/^[A-Z0-9]{2}$/, "errAirline"),
    flightNo: z.string().regex(/^\d{1,4}[A-Z]?$/, "errFlightNo"),
    operatingAirline: opt(z.string().regex(/^[A-Z0-9]{2}$/, "errAirline")),
    operatingFlightNo: opt(z.string().regex(/^\d{1,4}[A-Z]?$/, "errFlightNo")),
    cabin: z.enum(CABINS),
    fareClass: z.string().max(2),
    seat: z.string().max(5),
    aircraft: z.string().max(40),
    status: z.enum(STATUSES),
    notes: z.string().max(2000),
    milesStatus: z.enum(MILES),
    milesAmount: opt(z.string().regex(/^\d{1,7}$/, "errNumber")),
    programId: z.string(),
    companionIds: z.array(z.string()),
  })
  .superRefine((v, ctx) => {
    if (v.dep === v.arr) ctx.addIssue({ code: "custom", path: ["arr"], message: "errSameAirport" });
    if (!!v.arrTime !== !!v.arrDate)
      ctx.addIssue({ code: "custom", path: ["arrTime"], message: "errRequired" });
  });

export type FormValues = z.input<typeof flightSchema>;

/** Чистка ввода: верхний регистр, «SU 260» → SU + 260. */
export function tidy(v: FormValues): FormValues {
  const up = (s: string) => s.trim().toUpperCase();
  let airline = up(v.airline);
  let flightNo = up(v.flightNo).replace(/\s/g, "");
  const m = /^([A-Z0-9]{2})\s*(\d{1,4}[A-Z]?)$/.exec(flightNo);
  if (m && !airline) [, airline = "", flightNo = ""] = m;
  return {
    ...v,
    dep: up(v.dep),
    arr: up(v.arr),
    airline,
    flightNo: flightNo.replace(/^0+(?=\d)/, ""),
    operatingAirline: up(v.operatingAirline),
    operatingFlightNo: up(v.operatingFlightNo),
    fareClass: up(v.fareClass),
    seat: up(v.seat),
    aircraft: v.aircraft.trim(),
    notes: v.notes.trim(),
    milesAmount: v.milesAmount.trim(),
  };
}

export type Validated =
  | { ok: true; input: FlightInput; companionIds: string[] }
  | { ok: false; errors: Partial<Record<keyof FormValues, FormErr>> };

/** Проверка + вычисление пояса, расстояния и длительности по справочнику. */
export function validate(
  raw: FormValues,
  airport: (code: string) => Airport | undefined,
): Validated {
  const r = flightSchema.safeParse(tidy(raw));
  const errors: Partial<Record<keyof FormValues, FormErr>> = {};
  if (!r.success) {
    for (const i of r.error.issues) {
      const k = i.path[0] as keyof FormValues;
      errors[k] ??= (i.message.startsWith("err") ? i.message : "errRequired") as FormErr;
    }
    return { ok: false, errors };
  }
  const v = r.data;
  const a = airport(v.dep);
  const b = airport(v.arr);
  if (!a) errors.dep = "errAirport";
  if (!b) errors.arr = "errAirport";
  if (!a || !b) return { ok: false, errors };
  const dep_local = `${v.depDate}T${v.depTime}:00`;
  const arr_local = v.arrDate ? `${v.arrDate}T${v.arrTime}:00` : null;
  const duration = arr_local ? flightMinutes(dep_local, a.tz, arr_local, b.tz) : null;
  if (duration !== null && (duration <= 0 || duration > 30 * 60))
    return { ok: false, errors: { arrTime: "errArrBeforeDep" } };
  return {
    ok: true,
    companionIds: v.companionIds,
    input: {
      dep_iata: v.dep,
      arr_iata: v.arr,
      dep_local,
      arr_local,
      dep_tz: a.tz,
      arr_tz: b.tz,
      marketing_airline: v.airline,
      marketing_flight_no: v.flightNo,
      operating_airline: v.operatingAirline || null,
      operating_flight_no: v.operatingFlightNo || null,
      cabin: v.cabin,
      fare_class: v.fareClass || null,
      seat: v.seat || null,
      aircraft: v.aircraft || null,
      status: v.status,
      distance_km: Math.round(haversineKm(a, b)),
      duration_min: duration,
      notes: v.notes || null,
      miles_status: v.milesStatus,
      miles_amount: v.milesAmount ? Number(v.milesAmount) : null,
      loyalty_program_id: v.milesStatus === "none" ? null : v.programId || null,
    },
  };
}

export function emptyForm(today: string): FormValues {
  return {
    dep: "",
    arr: "",
    depDate: today,
    depTime: "",
    arrDate: "",
    arrTime: "",
    airline: "",
    flightNo: "",
    operatingAirline: "",
    operatingFlightNo: "",
    cabin: "economy",
    fareClass: "",
    seat: "",
    aircraft: "",
    status: "planned",
    notes: "",
    milesStatus: "none",
    milesAmount: "",
    programId: "",
    companionIds: [],
  };
}

export function formFromFlight(f: Flight): FormValues {
  return {
    dep: f.dep_iata,
    arr: f.arr_iata,
    depDate: f.dep_local.slice(0, 10),
    depTime: f.dep_local.slice(11, 16),
    arrDate: f.arr_local?.slice(0, 10) ?? "",
    arrTime: f.arr_local?.slice(11, 16) ?? "",
    airline: f.marketing_airline,
    flightNo: f.marketing_flight_no,
    operatingAirline: f.operating_airline ?? "",
    operatingFlightNo: f.operating_flight_no ?? "",
    cabin: f.cabin as FormValues["cabin"],
    fareClass: f.fare_class ?? "",
    seat: f.seat ?? "",
    aircraft: f.aircraft ?? "",
    status: f.status as FormValues["status"],
    notes: f.notes ?? "",
    milesStatus: f.miles_status as FormValues["milesStatus"],
    milesAmount: f.miles_amount?.toString() ?? "",
    programId: f.loyalty_program_id ?? "",
    companionIds: f.companion_ids,
  };
}
