// Агрегаты статистики: итоги периода, рекорды, топы, по годам/месяцам, паспорт стран, мили, CO₂,
// итоги года. Чистые функции — всё проверяется юнит-тестами.
import type { Flight } from "../data/flights";
import type { LoyaltyProgram } from "../data/loyalty";
import { airlineOf, CABINS, type Cabin, claimDeadline, depUtc, needsMiles, year } from "./flights";
import { haversineKm } from "./geo";
import { inRange, type Range } from "./period";
import type { Airport } from "./reference";

export const EARTH_KM = 40075;
export const MOON_KM = 384400;
const DAY = 86400000;

export type Lookup = (iata: string) => Airport | undefined;

/** Рейс с вычисленными расстоянием, временем в воздухе и аэропортами справочника. */
export type Leg = {
  f: Flight;
  dep?: Airport;
  arr?: Airport;
  km: number;
  min: number;
  /** Время взято не из рейса, а оценено по расстоянию. */
  estimated: boolean;
};

/** Время в воздухе по расстоянию: ~800 км/ч + 30 мин на взлёт и посадку. */
export const estimateMinutes = (km: number) => (km > 0 ? Math.round((km / 800) * 60 + 30) : 0);

export function toLeg(f: Flight, airport: Lookup): Leg {
  const dep = airport(f.dep_iata);
  const arr = airport(f.arr_iata);
  const km = f.distance_km ?? (dep && arr ? Math.round(haversineKm(dep, arr)) : 0);
  const known = f.duration_min && f.duration_min > 0 ? f.duration_min : 0;
  return { f, dep, arr, km, min: known || estimateMinutes(km), estimated: !known };
}

/**
 * Прошедшие неотменённые рейсы периода (по возрастанию вылета) и число предстоящих.
 * Рейс в прошлом со статусом «запланирован» считается состоявшимся — как и на глобусе.
 */
export function selectLegs(list: Flight[], range: Range, airport: Lookup, now: number) {
  const legs: Leg[] = [];
  let upcoming = 0;
  for (const f of list) {
    if (f.status === "cancelled" || !inRange(f.dep_local, range)) continue;
    if (depUtc(f) > now) upcoming++;
    else legs.push(toLeg(f, airport));
  }
  legs.sort((a, b) => depUtc(a.f) - depUtc(b.f));
  return { legs, upcoming };
}

// ===== CO₂ =====
// Оценка по расстоянию и классу: коэффициенты порядка DEFRA (кг CO₂ на пассажиро-км, без учёта
// неуглеродных эффектов), +8 % к дуге большого круга на реальный маршрут.
const UPLIFT = 1.08;
const CABIN_FACTOR: Record<"short" | "long", Record<Cabin, number>> = {
  short: { economy: 1, premium: 1.2, business: 1.5, first: 1.5 },
  long: { economy: 1, premium: 1.6, business: 2.9, first: 4 },
};
export function co2Kg(km: number, cabin: string): number {
  if (km <= 0) return 0;
  const base = km < 800 ? 0.14 : km < 3700 ? 0.09 : 0.1;
  const table = CABIN_FACTOR[km < 3700 ? "short" : "long"];
  const k = table[(CABINS as readonly string[]).includes(cabin) ? (cabin as Cabin) : "economy"];
  return km * UPLIFT * base * k;
}

// ===== итоги =====
export type Ranked = { key: string; count: number };
export type RouteStat = { a: string; b: string; count: number; km: number };

export type Summary = {
  flights: number;
  km: number;
  minutes: number;
  /** Хотя бы у одного рейса время оценено по расстоянию. */
  estimated: boolean;
  airports: number;
  countries: number;
  airlines: number;
  routes: number;
  /** Сколько раз облетели Землю по экватору. */
  aroundEarth: number;
  /** Доля пути до Луны, %. */
  moonPct: number;
  co2Kg: number;
  longest?: Leg;
  shortest?: Leg;
  /** Самый частый маршрут (без направления). */
  topRoute?: RouteStat;
  topAirports: Ranked[];
  topAirlines: Ranked[];
  topCompanions: Ranked[];
  /** Классы обслуживания в порядке CABINS, только встречающиеся. */
  cabins: Ranked[];
};

/** По убыванию числа, при равенстве — по ключу (стабильный порядок). */
export function rank(counts: Map<string, number>, limit = Infinity): Ranked[] {
  return [...counts]
    .map(([key, count]) => ({ key, count }))
    .sort((a, b) => b.count - a.count || a.key.localeCompare(b.key))
    .slice(0, limit);
}

const bump = (m: Map<string, number>, k: string, by = 1) => m.set(k, (m.get(k) ?? 0) + by);

export function summarize(legs: Leg[], top = 5): Summary {
  const airports = new Map<string, number>();
  const countries = new Set<string>();
  const airlines = new Map<string, number>();
  const companions = new Map<string, number>();
  const cabins = new Map<string, number>();
  const routes = new Map<string, RouteStat>();
  let km = 0;
  let minutes = 0;
  let estimated = false;
  let co2 = 0;
  let longest: Leg | undefined;
  let shortest: Leg | undefined;
  for (const l of legs) {
    const { f } = l;
    km += l.km;
    minutes += l.min;
    estimated ||= l.estimated;
    co2 += co2Kg(l.km, f.cabin);
    bump(airports, f.dep_iata);
    bump(airports, f.arr_iata);
    for (const a of [l.dep, l.arr]) if (a?.country) countries.add(a.country);
    bump(airlines, airlineOf(f));
    for (const c of f.companion_ids) bump(companions, c);
    bump(cabins, f.cabin);
    const [a, b] = [f.dep_iata, f.arr_iata].sort() as [string, string];
    const r = routes.get(`${a}-${b}`) ?? { a, b, count: 0, km: l.km };
    r.count++;
    routes.set(`${a}-${b}`, r);
    if (l.km > 0) {
      if (!longest || l.km > longest.km) longest = l;
      if (!shortest || l.km < shortest.km) shortest = l;
    }
  }
  const topRoute = [...routes.values()].sort(
    (p, q) => q.count - p.count || q.km - p.km || `${p.a}${p.b}`.localeCompare(`${q.a}${q.b}`),
  )[0];
  return {
    flights: legs.length,
    km,
    minutes,
    estimated,
    airports: airports.size,
    countries: countries.size,
    airlines: airlines.size,
    routes: routes.size,
    aroundEarth: km / EARTH_KM,
    moonPct: (km / MOON_KM) * 100,
    co2Kg: co2,
    longest,
    shortest,
    topRoute,
    topAirports: rank(airports, top),
    topAirlines: rank(airlines, top),
    topCompanions: rank(companions, top),
    cabins: CABINS.filter((c) => cabins.has(c)).map((c) => ({ key: c, count: cabins.get(c) ?? 0 })),
  };
}

// ===== ряды по времени =====
export type Bucket = { key: number; flights: number; km: number; minutes: number };

const emptyBucket = (key: number): Bucket => ({ key, flights: 0, km: 0, minutes: 0 });
const add = (b: Bucket, l: Leg) => {
  b.flights++;
  b.km += l.km;
  b.minutes += l.min;
};

/** По годам — непрерывно от первого до последнего года (пустые годы — нули). */
export function byYear(legs: Leg[]): Bucket[] {
  if (!legs.length) return [];
  const ys = legs.map((l) => year(l.f));
  const lo = Math.min(...ys);
  const hi = Math.max(...ys);
  const out = Array.from({ length: hi - lo + 1 }, (_, i) => emptyBucket(lo + i));
  for (const l of legs) add(out[year(l.f) - lo] as Bucket, l);
  return out;
}

/** По месяцам (1…12) одного года. */
export function byMonth(legs: Leg[], y: number): Bucket[] {
  const out = Array.from({ length: 12 }, (_, i) => emptyBucket(i + 1));
  for (const l of legs)
    if (year(l.f) === y) add(out[Number(l.f.dep_local.slice(5, 7)) - 1] as Bucket, l);
  return out;
}

// ===== паспорт стран =====
export type CountryVisit = {
  country: string;
  /** Первый рейс, коснувшийся страны (вылет или прилёт), за всё время. */
  first: Flight;
  /** Рейсов в выборке, коснувшихся страны. */
  flights: number;
  /** Аэропорты страны в выборке. */
  airports: string[];
  /** Первый визит пришёлся на выборку. */
  isNew: boolean;
};

/**
 * Страны выборки в порядке первого визита. Первый визит ищется по всему журналу (allLegs),
 * поэтому в периоде видно, какие страны в нём новые.
 */
export function passport(legs: Leg[], allLegs: Leg[]): CountryVisit[] {
  const first = new Map<string, Flight>();
  for (const l of [...allLegs, ...legs].sort((a, b) => depUtc(a.f) - depUtc(b.f)))
    for (const a of [l.dep, l.arr])
      if (a?.country && !first.has(a.country)) first.set(a.country, l.f);
  const inSel = new Set(legs.map((l) => l.f.id));
  const visits = new Map<string, { flights: Set<string>; airports: Set<string> }>();
  for (const l of legs)
    for (const a of [l.dep, l.arr]) {
      if (!a?.country) continue;
      let v = visits.get(a.country);
      if (!v) {
        v = { flights: new Set(), airports: new Set() };
        visits.set(a.country, v);
      }
      v.flights.add(l.f.id);
      v.airports.add(a.iata);
    }
  return [...visits]
    .map(([country, v]) => {
      const f = first.get(country) as Flight;
      return {
        country,
        first: f,
        flights: v.flights.size,
        airports: [...v.airports].sort(),
        isNew: inSel.has(f.id),
      };
    })
    .sort((p, q) => depUtc(p.first) - depUtc(q.first) || p.country.localeCompare(q.country));
}

/** Флаг-эмодзи по коду страны ISO 3166-1 alpha-2. */
export function flagEmoji(code: string): string {
  if (!/^[A-Za-z]{2}$/.test(code)) return "🏳️";
  return String.fromCodePoint(...[...code.toUpperCase()].map((c) => 0x1f1a5 + c.charCodeAt(0)));
}

// ===== мили =====
export type ProgramTotals = {
  /** null — рейсы с милями без программы. */
  id: string | null;
  /** Начислено (сумма miles_amount). */
  credited: number;
  /** Заявлено и ждёт начисления (сумма известных miles_amount). */
  pending: number;
  /** Рейсов ждут начисления. */
  pendingFlights: number;
  /** Прошедших рейсов, по которым мили ещё не заявлены. */
  todo: number;
};

/** Итоги по программам: все программы (даже пустые) и «без программы», если такие рейсы есть. */
export function milesByProgram(
  flights: Flight[],
  programs: Pick<LoyaltyProgram, "id">[],
  now: number,
): ProgramTotals[] {
  const known = new Set(programs.map((p) => p.id));
  const map = new Map<string | null, ProgramTotals>(
    programs.map((p) => [p.id, { id: p.id, credited: 0, pending: 0, pendingFlights: 0, todo: 0 }]),
  );
  for (const f of flights) {
    if (f.status === "cancelled" || f.miles_status === "none") continue;
    const id =
      f.loyalty_program_id && known.has(f.loyalty_program_id) ? f.loyalty_program_id : null;
    let t = map.get(id);
    if (!t) {
      t = { id, credited: 0, pending: 0, pendingFlights: 0, todo: 0 };
      map.set(id, t);
    }
    if (f.miles_status === "credited") t.credited += f.miles_amount ?? 0;
    else if (f.miles_status === "claimed") {
      t.pending += f.miles_amount ?? 0;
      t.pendingFlights++;
    } else if (needsMiles(f, now)) t.todo++;
  }
  const out = [...map.values()];
  return out.filter((t) => t.id !== null || t.credited || t.pendingFlights || t.todo);
}

export type MilesTodo = {
  f: Flight;
  /** Крайний срок заявки (undefined — нет программы со сроком). */
  deadline?: number;
  overdue: boolean;
  /** Целых дней до срока (0 — сегодня последний день). */
  daysLeft?: number;
};

/** Незаявленные мили: сначала просроченные и ближайшие сроки, без срока — в конце. */
export function milesTodo(
  flights: Flight[],
  programs: Pick<LoyaltyProgram, "id" | "claim_window_days">[],
  now: number,
): MilesTodo[] {
  const win = new Map(programs.map((p) => [p.id, p.claim_window_days]));
  return flights
    .filter((f) => needsMiles(f, now))
    .map((f) => {
      const deadline = claimDeadline(
        f,
        f.loyalty_program_id ? win.get(f.loyalty_program_id) : undefined,
      );
      return deadline === undefined
        ? { f, overdue: false }
        : {
            f,
            deadline,
            overdue: deadline < now,
            daysLeft: Math.floor((deadline - now) / DAY),
          };
    })
    .sort(
      (a, b) => (a.deadline ?? Infinity) - (b.deadline ?? Infinity) || depUtc(a.f) - depUtc(b.f),
    );
}

/** Заявлены, но не начислены — по возрастанию даты вылета. */
export const awaitingCredit = (flights: Flight[]) =>
  flights
    .filter((f) => f.status !== "cancelled" && f.miles_status === "claimed")
    .sort((a, b) => depUtc(a) - depUtc(b));

// ===== итоги года =====
export type YearReview = {
  year: number;
  summary: Summary;
  months: Bucket[];
  /** Самый «лётный» месяц (1…12), при равенстве — ранний; undefined — нет рейсов. */
  busiestMonth?: Bucket;
  countries: CountryVisit[];
  newCountries: CountryVisit[];
  first?: Leg;
  last?: Leg;
};

/** Годы, в которых есть прошедшие неотменённые рейсы, — новые сверху. */
export function reviewYears(allLegs: Leg[]): number[] {
  return [...new Set(allLegs.map((l) => year(l.f)))].sort((a, b) => b - a);
}

export function yearReview(allLegs: Leg[], y: number): YearReview {
  const legs = allLegs.filter((l) => year(l.f) === y);
  const months = byMonth(legs, y);
  const busiest = months.reduce<Bucket | undefined>(
    (best, b) => (b.flights > (best?.flights ?? 0) ? b : best),
    undefined,
  );
  const countries = passport(legs, allLegs);
  return {
    year: y,
    summary: summarize(legs),
    months,
    busiestMonth: busiest,
    countries,
    newCountries: countries.filter((c) => c.isNew),
    first: legs[0],
    last: legs.at(-1),
  };
}
