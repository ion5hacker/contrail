// Постобработка распознанного билета → черновик для экрана проверки:
// проверка IATA по справочнику, дата прилёта по поясам, «я» среди пассажиров, попутчики, дубли.
import type { ParsedBooking, ParsedSegment } from "../../../supabase/functions/_shared/ticket";
import type { Companion } from "../../data/companions";
import type { Flight } from "../../data/flights";
import { emptyForm, type FormValues } from "../flightForm";
import { flightMinutes, haversineKm } from "../geo";
import type { Airline, Airport } from "../reference";

export type ParserKind = "ai" | "heuristic";
export type SegAction = "new" | "merge" | "skip";

export type DraftSegment = {
  key: string;
  values: FormValues;
  /** Поля с низкой уверенностью — подсвечиваются. */
  low: Partial<Record<keyof FormValues, true>>;
  duplicateOf: string | null;
  action: SegAction;
};

export type DraftPassenger = {
  key: string;
  raw: string;
  /** Имя для попутчика: «Anna Sidorova». */
  display: string;
  ticket: string | null;
  companionId: string | null;
  /** Добавлять ли к рейсам как попутчика. */
  include: boolean;
};

export type Draft = {
  pnr: string | null;
  issuingAirline: string | null;
  bookedAt: string | null;
  passengers: DraftPassenger[];
  /** key пассажира «я» или null. */
  me: string | null;
  /** «Я» определён по профилю автоматически. */
  meAuto: boolean;
  segments: DraftSegment[];
};

const TITLES = new Set(["MR", "MRS", "MS", "MISS", "MSTR", "DR", "CHD", "INF", "PROF"]);

/** Ключ имени для сравнения: латинские слова без титулов, по алфавиту. */
export function nameTokens(s: string): string[] {
  return s
    .normalize("NFKD")
    .replace(/\p{M}/gu, "")
    .toUpperCase()
    .split(/[^A-Z]+/)
    .filter((w) => w.length > 1 && !TITLES.has(w))
    .sort();
}

/** Совпадение имён: одинаковые слова или одно содержит все слова другого (≥2 слов). */
export function sameName(a: string, b: string): boolean {
  const x = nameTokens(a);
  const y = nameTokens(b);
  if (!x.length || !y.length) return false;
  const [s, l] = x.length <= y.length ? [x, y] : [y, x];
  if (s.length < 2 && l.length > 1) return false;
  return s.every((w) => l.includes(w));
}

/** «SIDOROVA/ANNA MS» → «Anna Sidorova»; без косой черты порядок сохраняется. */
export function displayName(raw: string): string {
  const cap = (w: string) =>
    w
      .toLowerCase()
      .replace(/(^|[\s'-])(\p{L})/gu, (_, p: string, c: string) => p + c.toUpperCase());
  const clean = (s: string) =>
    s
      .split(/\s+/)
      .filter((w) => w && !TITLES.has(w.toUpperCase()))
      .join(" ");
  const [sur, given] = raw.split("/");
  if (given !== undefined) return cap(`${clean(given)} ${clean(sur ?? "")}`.trim());
  return cap(clean(raw));
}

const addDays = (date: string, n: number) =>
  new Date(Date.parse(`${date}T00:00:00Z`) + n * 86400000).toISOString().slice(0, 10);

/** Дата прилёта, если не указана: подбирается так, чтобы длительность была правдоподобной. */
export function resolveArrDate(
  depDate: string,
  depTime: string,
  arrTime: string,
  a?: Airport,
  b?: Airport,
): string {
  if (!a || !b) return arrTime < depTime ? addDays(depDate, 1) : depDate;
  const expect = (haversineKm(a, b) / 800) * 60 + 30;
  let best = depDate;
  let bestErr = Infinity;
  for (const k of [0, 1, -1, 2]) {
    const d = addDays(depDate, k);
    const min = flightMinutes(`${depDate}T${depTime}`, a.tz, `${d}T${arrTime}`, b.tz);
    if (min < 15 || min > 22 * 60) continue;
    const err = Math.abs(min - expect);
    if (err < bestErr) {
      bestErr = err;
      best = d;
    }
  }
  return best;
}

type Ctx = {
  airport: (c: string) => Airport | undefined;
  airline: (c: string) => Airline | undefined;
  passportName: string | null;
  companions: Companion[];
  flights: Flight[];
  today: string;
};

const LOW = 0.6;

function segmentDraft(s: ParsedSegment, i: number, ctx: Ctx): DraftSegment {
  const v = emptyForm(ctx.today);
  const low: DraftSegment["low"] = {};
  const a = s.dep_iata ? ctx.airport(s.dep_iata) : undefined;
  const b = s.arr_iata ? ctx.airport(s.arr_iata) : undefined;
  v.dep = s.dep_iata ?? "";
  v.arr = s.arr_iata ?? "";
  v.depDate = s.dep_date ?? "";
  v.depTime = s.dep_time ?? "";
  v.arrTime = s.arr_time ?? "";
  v.arrDate =
    s.arr_time && s.dep_date
      ? (s.arr_date ?? resolveArrDate(s.dep_date, s.dep_time ?? "00:00", s.arr_time, a, b))
      : "";
  v.airline = s.marketing_airline ?? "";
  v.flightNo = s.marketing_flight_no ?? "";
  v.operatingAirline = s.operating_airline ?? "";
  v.operatingFlightNo = s.operating_flight_no ?? "";
  v.cabin = s.cabin ?? "economy";
  v.fareClass = s.fare_class ?? "";
  v.seat = s.seat ?? "";
  v.aircraft = s.aircraft ?? "";
  v.status = v.depDate && v.depDate < ctx.today ? "flown" : "planned";

  const c = s.confidence;
  if (c.dep_iata < LOW || !a) low.dep = true;
  if (c.arr_iata < LOW || !b) low.arr = true;
  if (c.dep_date < LOW) low.depDate = true;
  if (c.dep_time < LOW) low.depTime = true;
  if (c.arr_time < LOW) low.arrTime = true;
  if (!s.arr_date && s.arr_time) low.arrDate = true;
  if (c.flight_no < LOW || !v.airline || !ctx.airline(v.airline)) low.airline = true;
  if (c.flight_no < LOW || !v.flightNo) low.flightNo = true;

  const dup = ctx.flights.find(
    (f) =>
      f.dep_local.slice(0, 10) === v.depDate &&
      f.marketing_airline === v.airline &&
      f.marketing_flight_no === v.flightNo,
  );
  return {
    key: String(i),
    values: v,
    low,
    duplicateOf: dup?.id ?? null,
    action: dup ? "merge" : "new",
  };
}

export function buildDraft(b: ParsedBooking, ctx: Ctx): Draft {
  const passengers: DraftPassenger[] = b.passengers.map((p, i) => {
    const display = displayName(p.name);
    const existing = ctx.companions.find(
      (c) => sameName(c.name, p.name) || sameName(c.name, display),
    );
    return {
      key: String(i),
      raw: p.name,
      display,
      ticket: p.ticket_number,
      companionId: existing?.id ?? null,
      include: true,
    };
  });
  const me = ctx.passportName
    ? passengers.find((p) => sameName(p.raw, ctx.passportName ?? ""))
    : undefined;
  // Единственный пассажир без имени в профиле — почти наверняка «я», но спросим.
  const meGuess = me ?? (passengers.length === 1 ? passengers[0] : undefined);
  if (meGuess) meGuess.include = false;
  const segments = b.segments.map((s, i) => segmentDraft(s, i, ctx));
  return {
    pnr: b.pnr,
    issuingAirline: b.issuing_airline,
    bookedAt: b.booked_at,
    passengers,
    me: meGuess?.key ?? null,
    meAuto: Boolean(me),
    segments,
  };
}

/** Новые попутчики и ссылки для import_booking: существующие id или «new:<key>». */
export function companionRefs(d: Draft): {
  newCompanions: { key: string; name: string }[];
  refs: string[];
} {
  const others = d.passengers.filter((p) => p.key !== d.me && p.include);
  return {
    newCompanions: others
      .filter((p) => !p.companionId)
      .map((p) => ({ key: p.key, name: p.display })),
    refs: others.map((p) => p.companionId ?? `new:${p.key}`),
  };
}
