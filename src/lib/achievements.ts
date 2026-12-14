// Достижения: считаются по всему журналу (прошедшие неотменённые рейсы), без хранения в БД.
// Рейсы проходятся по порядку вылета, поэтому у каждого полученного достижения известен рейс,
// которым оно открылось. Чистые функции — проверяются юнит-тестами.
import { airlineOf, year } from "./flights";
import type { Airport } from "./reference";
import { EARTH_KM, type Leg, MOON_KM } from "./stats";

// ===== континенты =====
export type Continent = "AF" | "AS" | "EU" | "NA" | "SA" | "OC";
const TABLE: Record<Continent, string> = {
  AF: "DZ AO BJ BW BF BI CV CM CF TD KM CG CD CI DJ EG GQ ER SZ ET GA GM GH GN GW KE LS LR LY MG MW ML MR MU YT MA MZ NA NE NG RE RW SH ST SN SC SL SO ZA SS SD TZ TG TN UG EH ZM ZW",
  AS: "AF AM AZ BH BD BT BN KH CN GE HK IN ID IR IQ IL JO JP KZ KW KG LA LB MO MY MV MN MM NP KP OM PK PS PH QA SA SG KR LK SY TW TJ TH TL TR TM AE UZ VN YE IO CX CC",
  EU: "AL AD AT BY BE BA BG HR CY CZ DK EE FO FI FR DE GI GR GG HU IS IE IM IT JE XK LV LI LT LU MT MD MC ME NL MK NO PL PT RO RU SM RS SK SI ES SJ SE CH UA GB VA AX",
  NA: "AI AG AW BS BB BZ BM BQ VG CA KY CR CU CW DM DO SV GL GD GP GT HT HN JM MQ MX MS NI PA PR BL KN LC MF PM VC SX TT TC US VI UM",
  SA: "AR BO BR CL CO EC FK GF GY PY PE SR UY VE",
  OC: "AS AU CK FJ PF GU KI MH FM NR NC NZ NU NF MP PW PG PN WS SB TK TO TV VU WF",
};
const BY_COUNTRY = new Map<string, Continent>();
for (const [c, list] of Object.entries(TABLE) as [Continent, string][])
  for (const code of list.split(" ")) BY_COUNTRY.set(code, c);

/** Континент аэропорта. Россия за Уралом и азиатская Турция — Азия. */
export function continentOf(a: Pick<Airport, "country" | "lat" | "lon">): Continent | undefined {
  if (a.country === "RU") return a.lon > 60 ? "AS" : "EU";
  if (a.country === "TR") return a.lat > 40.6 && a.lon < 29.05 ? "EU" : "AS";
  return BY_COUNTRY.get(a.country);
}

// ===== накопленное состояние =====
type Acc = {
  flights: number;
  km: number;
  minutes: number;
  maxKm: number;
  countries: Set<string>;
  continents: Set<Continent>;
  airports: Set<string>;
  airlines: Map<string, number>;
  maxAirline: number;
  transcon: number;
  equator: number;
  business: number;
  firstClass: number;
  redeye: number;
  together: number;
  perDay: Map<string, number>;
  maxDay: number;
  perYear: Map<number, number>;
  maxYear: number;
};

const newAcc = (): Acc => ({
  flights: 0,
  km: 0,
  minutes: 0,
  maxKm: 0,
  countries: new Set(),
  continents: new Set(),
  airports: new Set(),
  airlines: new Map(),
  maxAirline: 0,
  transcon: 0,
  equator: 0,
  business: 0,
  firstClass: 0,
  redeye: 0,
  together: 0,
  perDay: new Map(),
  maxDay: 0,
  perYear: new Map(),
  maxYear: 0,
});

function bump<K>(m: Map<K, number>, k: K): number {
  const v = (m.get(k) ?? 0) + 1;
  m.set(k, v);
  return v;
}

function step(s: Acc, l: Leg) {
  const { f, dep, arr } = l;
  s.flights++;
  s.km += l.km;
  s.minutes += l.min;
  s.maxKm = Math.max(s.maxKm, l.km);
  s.airports.add(f.dep_iata).add(f.arr_iata);
  const c1 = dep && continentOf(dep);
  const c2 = arr && continentOf(arr);
  for (const a of [dep, arr]) if (a?.country) s.countries.add(a.country);
  for (const c of [c1, c2]) if (c) s.continents.add(c);
  if (c1 && c2 && c1 !== c2) s.transcon++;
  if (dep && arr && dep.lat * arr.lat < 0) s.equator++;
  s.maxAirline = Math.max(s.maxAirline, bump(s.airlines, airlineOf(f)));
  if (f.cabin === "business" || f.cabin === "first") s.business++;
  if (f.cabin === "first") s.firstClass++;
  const hh = f.dep_local.slice(11, 13);
  if (hh && (Number(hh) >= 23 || Number(hh) < 5)) s.redeye++;
  if (f.companion_ids.length) s.together++;
  s.maxDay = Math.max(s.maxDay, bump(s.perDay, f.dep_local.slice(0, 10)));
  s.maxYear = Math.max(s.maxYear, bump(s.perYear, year(f)));
}

// ===== список =====
/** Как показывать прогресс: числом, расстоянием, часами или только «да/нет». */
export type AchKind = "count" | "km" | "hours" | "once";

type Def = {
  id: string;
  icon: string;
  kind: AchKind;
  target: number;
  value: (s: Acc) => number;
};

const DEFS: Def[] = [
  { id: "firstFlight", icon: "🛫", kind: "once", target: 1, value: (s) => s.flights },
  { id: "flights10", icon: "🔟", kind: "count", target: 10, value: (s) => s.flights },
  { id: "flights50", icon: "✈️", kind: "count", target: 50, value: (s) => s.flights },
  { id: "flights100", icon: "💯", kind: "count", target: 100, value: (s) => s.flights },
  { id: "km10k", icon: "🛣️", kind: "km", target: 10000, value: (s) => s.km },
  { id: "earth", icon: "🌍", kind: "km", target: EARTH_KM, value: (s) => s.km },
  { id: "km100k", icon: "🚀", kind: "km", target: 100000, value: (s) => s.km },
  { id: "moon", icon: "🌙", kind: "km", target: MOON_KM, value: (s) => s.km },
  { id: "day", icon: "🕐", kind: "hours", target: 24 * 60, value: (s) => s.minutes },
  { id: "hours100", icon: "⏱️", kind: "hours", target: 100 * 60, value: (s) => s.minutes },
  { id: "countries5", icon: "🧳", kind: "count", target: 5, value: (s) => s.countries.size },
  { id: "countries10", icon: "🗺️", kind: "count", target: 10, value: (s) => s.countries.size },
  { id: "countries25", icon: "🌐", kind: "count", target: 25, value: (s) => s.countries.size },
  { id: "countries50", icon: "📕", kind: "count", target: 50, value: (s) => s.countries.size },
  { id: "transcon", icon: "🌉", kind: "once", target: 1, value: (s) => s.transcon },
  { id: "continents3", icon: "🧭", kind: "count", target: 3, value: (s) => s.continents.size },
  { id: "continents6", icon: "🏆", kind: "count", target: 6, value: (s) => s.continents.size },
  { id: "equator", icon: "🐧", kind: "once", target: 1, value: (s) => s.equator },
  { id: "longHaul", icon: "🌏", kind: "km", target: 5000, value: (s) => s.maxKm },
  { id: "ultraLong", icon: "🛰️", kind: "km", target: 10000, value: (s) => s.maxKm },
  { id: "airports25", icon: "🛬", kind: "count", target: 25, value: (s) => s.airports.size },
  { id: "airlines10", icon: "🎫", kind: "count", target: 10, value: (s) => s.airlines.size },
  { id: "loyal", icon: "💙", kind: "count", target: 10, value: (s) => s.maxAirline },
  { id: "business", icon: "🥂", kind: "once", target: 1, value: (s) => s.business },
  { id: "firstClass", icon: "👑", kind: "once", target: 1, value: (s) => s.firstClass },
  { id: "redeye", icon: "🦉", kind: "once", target: 1, value: (s) => s.redeye },
  { id: "together", icon: "🤝", kind: "once", target: 1, value: (s) => s.together },
  { id: "day3", icon: "🏃", kind: "count", target: 3, value: (s) => s.maxDay },
  { id: "year12", icon: "📆", kind: "count", target: 12, value: (s) => s.maxYear },
];

export const ACHIEVEMENT_IDS = DEFS.map((d) => d.id);

export type Achievement = {
  id: string;
  icon: string;
  kind: AchKind;
  target: number;
  /** Текущее значение (не больше цели). */
  value: number;
  /** Рейс, которым достижение открылось; нет — ещё не получено. */
  unlockedBy?: Leg;
};

/** Все достижения в порядке списка; legs — по возрастанию вылета (как из selectLegs). */
export function achievements(legs: Leg[]): Achievement[] {
  const s = newAcc();
  const by = new Map<string, Leg>();
  for (const l of legs) {
    step(s, l);
    for (const d of DEFS) if (!by.has(d.id) && d.value(s) >= d.target) by.set(d.id, l);
  }
  return DEFS.map((d) => ({
    id: d.id,
    icon: d.icon,
    kind: d.kind,
    target: d.target,
    value: Math.min(d.value(s), d.target),
    unlockedBy: by.get(d.id),
  }));
}

/** Полученные — от новых к старым, затем остальные по близости к цели. */
export function sortAchievements(list: Achievement[]): Achievement[] {
  const time = (a: Achievement) => (a.unlockedBy ? Date.parse(a.unlockedBy.f.dep_local) : 0);
  return [...list].sort((a, b) =>
    a.unlockedBy || b.unlockedBy ? time(b) - time(a) : b.value / b.target - a.value / a.target || 0,
  );
}
