// Форма перелёта: значения-строки → проверка Zod → FlightInput для БД.
import type { Flight, FlightInput } from "../data/flights";
import {
  CABINS,
  type Cabin,
  type FlightStatus,
  MILES,
  type MilesStatus,
  STATUSES,
} from "./flights";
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

// Проверка вручную, без Zod: zod — ~20 KB gzip в главном чанке ради десятка регулярок.
export type FormValues = {
  dep: string;
  arr: string;
  depDate: string;
  depTime: string;
  arrDate: string;
  arrTime: string;
  airline: string;
  flightNo: string;
  operatingAirline: string;
  operatingFlightNo: string;
  cabin: Cabin;
  fareClass: string;
  seat: string;
  aircraft: string;
  status: FlightStatus;
  notes: string;
  milesStatus: MilesStatus;
  milesAmount: string;
  programId: string;
  companionIds: string[];
};

type Rule = {
  re?: RegExp;
  optional?: boolean;
  max?: number;
  oneOf?: readonly string[];
  err: FormErr;
};
const DATE = /^\d{4}-\d{2}-\d{2}$/;
const TIME = /^\d{2}:\d{2}$/;
const AIRLINE = /^[A-Z0-9]{2}$/;
const FLIGHT_NO = /^\d{1,4}[A-Z]?$/;
const RULES: Partial<Record<keyof FormValues, Rule>> = {
  dep: { re: /^[A-Z]{3}$/, err: "errAirport" },
  arr: { re: /^[A-Z]{3}$/, err: "errAirport" },
  depDate: { re: DATE, err: "errRequired" },
  depTime: { re: TIME, err: "errRequired" },
  arrDate: { re: DATE, optional: true, err: "errRequired" },
  arrTime: { re: TIME, optional: true, err: "errRequired" },
  airline: { re: AIRLINE, err: "errAirline" },
  flightNo: { re: FLIGHT_NO, err: "errFlightNo" },
  operatingAirline: { re: AIRLINE, optional: true, err: "errAirline" },
  operatingFlightNo: { re: FLIGHT_NO, optional: true, err: "errFlightNo" },
  cabin: { oneOf: CABINS, err: "errRequired" },
  fareClass: { max: 2, err: "errRequired" },
  seat: { max: 5, err: "errRequired" },
  aircraft: { max: 40, err: "errRequired" },
  status: { oneOf: STATUSES, err: "errRequired" },
  notes: { max: 2000, err: "errRequired" },
  milesStatus: { oneOf: MILES, err: "errRequired" },
  milesAmount: { re: /^\d{1,7}$/, optional: true, err: "errNumber" },
};

/** Ошибки полей (первая на поле); пустой объект — всё в порядке. */
export function checkForm(v: FormValues): Partial<Record<keyof FormValues, FormErr>> {
  const errors: Partial<Record<keyof FormValues, FormErr>> = {};
  for (const [k, r] of Object.entries(RULES) as [keyof FormValues, Rule][]) {
    const x = v[k];
    if (typeof x !== "string") {
      errors[k] = r.err;
      continue;
    }
    if (r.optional && x === "") continue;
    const bad =
      (r.re && !r.re.test(x)) ||
      (r.max !== undefined && x.length > r.max) ||
      (r.oneOf && !r.oneOf.includes(x));
    if (bad) errors[k] = r.err;
  }
  if (v.dep === v.arr) errors.arr ??= "errSameAirport";
  if (!!v.arrTime !== !!v.arrDate) errors.arrTime ??= "errRequired";
  return errors;
}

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
  const v = tidy(raw);
  const errors = checkForm(v);
  if (Object.keys(errors).length) return { ok: false, errors };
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
