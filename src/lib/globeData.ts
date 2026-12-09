// Чистая логика глобуса: период, выборка, маршруты, аэропорты, цвета, счётчики, проигрывание.
import type { Flight } from "../data/flights";
import { depUtc, year } from "./flights";
import { greatCircle, haversineKm, type LatLon } from "./geo";
import type { Airport } from "./reference";

export type PeriodPreset = "all" | "thisYear" | "lastYear" | "custom";
/** from/to — даты YYYY-MM-DD включительно (только для custom). */
export type Period = { preset: PeriodPreset; from?: string; to?: string };
export type ColorBy = "year" | "airline";
export type GlobeStyle = "dots" | "night";
export type Mode = "dark" | "light";

// ===== палитры (проверены валидатором dataviz: ordinal / categorical --pairs all) =====
// Годы — порядковая шкала одного оттенка: от самого заметного (последний год) к блёклому.
export const YEAR_STEPS: Record<Mode, readonly string[]> = {
  dark: ["#cce3fd", "#84b9f3", "#338ced", "#2370cd", "#1757ac"],
  light: ["#0e3d7e", "#1757ac", "#2370cd", "#338ced", "#6aabf1"],
};
// Авиакомпании — 3 категориальных слота (больше на карте не различимы), остальные — «другие».
export const AIRLINE_SLOTS: Record<Mode, readonly string[]> = {
  dark: ["#338ced", "#e76624", "#00a888"],
  light: ["#257de0", "#f47230", "#00b894"],
};
export const OTHER_COLOR: Record<Mode, string> = { dark: "#7a84a3", light: "#9a937f" };
export const HOME_COLOR: Record<Mode, string> = { dark: "#f0abfc", light: "#a21caf" };

const day = (local: string) => local.slice(0, 10);
export const airlineOf = (f: Pick<Flight, "operating_airline" | "marketing_airline">) =>
  f.operating_airline || f.marketing_airline;

/** Границы периода (включительно) по дате «сегодня» YYYY-MM-DD. */
export function periodRange(p: Period, today: string): { from?: string; to?: string } {
  const y = Number(today.slice(0, 4));
  if (p.preset === "thisYear") return { from: `${y}-01-01`, to: `${y}-12-31` };
  if (p.preset === "lastYear") return { from: `${y - 1}-01-01`, to: `${y - 1}-12-31` };
  if (p.preset === "custom") {
    const { from, to } = p;
    return from && to && from > to ? { from: to, to: from } : { from, to };
  }
  return {};
}

/** Неотменённые рейсы периода (и попутчика), по возрастанию времени вылета. */
export function selectFlights(
  list: Flight[],
  period: Period,
  companion: string,
  today: string,
): Flight[] {
  const { from, to } = periodRange(period, today);
  return list
    .filter(
      (f) =>
        f.status !== "cancelled" &&
        (!from || day(f.dep_local) >= from) &&
        (!to || day(f.dep_local) <= to) &&
        (!companion || f.companion_ids.includes(companion)),
    )
    .sort((a, b) => depUtc(a) - depUtc(b));
}

// ===== цвета, привязанные к сущности (не к рангу в выборке) =====
export type Coloring = {
  /** Ключ серии для рейса: год ("2025" / "≤2021") или код авиакомпании / "other". */
  key: (f: Flight) => string;
  /** Индекс цвета: шаг шкалы годов или слот авиакомпании; -1 — «другие». */
  slot: (key: string) => number;
};

/**
 * Годы считаются от самого позднего года всего журнала (не выборки), авиакомпании ранжируются
 * по всему журналу — фильтр периода/попутчика не перекрашивает оставшиеся дуги.
 */
export function makeColoring(all: Flight[], by: ColorBy): Coloring {
  const live = all.filter((f) => f.status !== "cancelled");
  if (by === "year") {
    const top = Math.max(0, ...live.map(year));
    const steps = YEAR_STEPS.dark.length;
    const oldest = top - steps + 1;
    return {
      key: (f) => (year(f) <= oldest ? `≤${oldest}` : String(year(f))),
      slot: (k) =>
        k.startsWith("≤") ? steps - 1 : Math.max(0, Math.min(steps - 1, top - Number(k))),
    };
  }
  const freq = new Map<string, number>();
  for (const f of live) freq.set(airlineOf(f), (freq.get(airlineOf(f)) ?? 0) + 1);
  const ranked = [...freq]
    .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
    .slice(0, AIRLINE_SLOTS.dark.length)
    .map(([code]) => code);
  return {
    key: (f) => (ranked.includes(airlineOf(f)) ? airlineOf(f) : "other"),
    slot: (k) => ranked.indexOf(k),
  };
}

export function colorOf(slot: number, by: ColorBy, mode: Mode): string {
  if (slot < 0) return OTHER_COLOR[mode];
  return (by === "year" ? YEAR_STEPS : AIRLINE_SLOTS)[mode][slot] ?? OTHER_COLOR[mode];
}

// ===== сцена =====
export type GlobePoint = {
  iata: string;
  lat: number;
  lng: number;
  country: string;
  visits: number;
  home: boolean;
};

export type GlobeRoute = {
  id: string;
  a: GlobePoint;
  b: GlobePoint;
  /** Рейсы маршрута по возрастанию времени. */
  flights: Flight[];
  colorKey: string;
  slot: number;
  km: number;
  /** Все рейсы маршрута ещё впереди. */
  upcoming: boolean;
  /** Порядковый номер первого прошедшего рейса маршрута в проигрывании (Infinity — нет). */
  firstPlay: number;
};

export type GlobeStats = { flights: number; km: number; airports: number; countries: number };

export type GlobeScene = {
  routes: GlobeRoute[];
  points: GlobePoint[];
  stats: GlobeStats;
  upcoming: number;
  /** Ключи серий, встречающиеся в выборке, в порядке легенды. */
  legend: { key: string; slot: number }[];
  /** Прошедшие рейсы по порядку — для проигрывания. */
  played: Flight[];
};

const flightKm = (f: Flight, a: LatLon, b: LatLon) =>
  f.distance_km ?? Math.round(haversineKm(a, b));

export function buildScene(
  flights: Flight[],
  airport: (iata: string) => Airport | undefined,
  coloring: Coloring,
  home: string | null | undefined,
  now: number,
): GlobeScene {
  const points = new Map<string, GlobePoint>();
  const point = (a: Airport) => {
    let p = points.get(a.iata);
    if (!p) {
      p = { iata: a.iata, lat: a.lat, lng: a.lon, country: a.country, visits: 0, home: false };
      points.set(a.iata, p);
    }
    return p;
  };
  const routes = new Map<string, GlobeRoute>();
  const played: Flight[] = [];
  let upcoming = 0;
  for (const f of flights) {
    const da = airport(f.dep_iata);
    const aa = airport(f.arr_iata);
    if (!da || !aa || da.iata === aa.iata) continue;
    const future = depUtc(f) > now;
    if (future) upcoming++;
    else played.push(f);
    const pa = point(da);
    const pb = point(aa);
    pa.visits++;
    pb.visits++;
    const colorKey = coloring.key(f);
    const [x, y] = da.iata < aa.iata ? [pa, pb] : [pb, pa];
    const id = `${x.iata}-${y.iata}|${colorKey}`;
    let r = routes.get(id);
    if (!r) {
      r = {
        id,
        a: x,
        b: y,
        flights: [],
        colorKey,
        slot: coloring.slot(colorKey),
        km: flightKm(f, da, aa),
        upcoming: true,
        firstPlay: Number.POSITIVE_INFINITY,
      };
      routes.set(id, r);
    }
    r.flights.push(f);
    if (!future) {
      r.upcoming = false;
      r.firstPlay = Math.min(r.firstPlay, played.length - 1);
    }
  }
  if (home) {
    const h = airport(home);
    if (h) point(h).home = true;
  }
  const keys = new Map<string, number>();
  for (const r of routes.values()) keys.set(r.colorKey, r.slot);
  const legend = [...keys]
    .map(([key, slot]) => ({ key, slot }))
    .sort((p, q) => (p.slot < 0 ? 99 : p.slot) - (q.slot < 0 ? 99 : q.slot));
  return {
    routes: [...routes.values()],
    points: [...points.values()],
    stats: cumulativeStats(played, airport).at(-1) ?? EMPTY_STATS,
    upcoming,
    legend,
    played,
  };
}

export const EMPTY_STATS: GlobeStats = { flights: 0, km: 0, airports: 0, countries: 0 };

/** Нарастающие счётчики: элемент i — после i+1 рейсов. */
export function cumulativeStats(
  played: Flight[],
  airport: (iata: string) => Airport | undefined,
): GlobeStats[] {
  const ap = new Set<string>();
  const co = new Set<string>();
  let km = 0;
  const out: GlobeStats[] = [];
  for (const f of played) {
    const da = airport(f.dep_iata);
    const aa = airport(f.arr_iata);
    if (da && aa) {
      km += flightKm(f, da, aa);
      for (const a of [da, aa]) {
        ap.add(a.iata);
        if (a.country) co.add(a.country);
      }
    }
    out.push({ flights: out.length + 1, km, airports: ap.size, countries: co.size });
  }
  return out;
}

/** Длительность шага проигрывания: всё проигрывание — 6…30 с. */
export const playStepMs = (n: number) => (n ? Math.min(30_000, Math.max(6_000, n * 700)) / n : 0);

/** Центр набора точек (средний единичный вектор, с весами). */
export function centerOf(points: { lat: number; lng: number; w?: number }[]): LatLon | null {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const p of points) {
    const la = (p.lat * Math.PI) / 180;
    const lo = (p.lng * Math.PI) / 180;
    const w = p.w ?? 1;
    x += w * Math.cos(la) * Math.cos(lo);
    y += w * Math.cos(la) * Math.sin(lo);
    z += w * Math.sin(la);
  }
  const r = Math.hypot(x, y, z);
  if (r < 1e-9) return null;
  return { lat: (Math.asin(z / r) * 180) / Math.PI, lon: (Math.atan2(y, x) * 180) / Math.PI };
}

/** Середина дуги большого круга. */
export function midpoint(a: { lat: number; lng: number }, b: { lat: number; lng: number }): LatLon {
  return centerOf([a, b]) ?? { lat: a.lat, lon: a.lng };
}

/** Ближайший к точке касания аэропорт в пределах maxKm. */
export function nearestPoint(
  at: LatLon,
  points: GlobePoint[],
  maxKm: number,
): GlobePoint | undefined {
  let best: GlobePoint | undefined;
  let bestKm = maxKm;
  for (const p of points) {
    const d = haversineKm(at, { lat: p.lat, lon: p.lng });
    if (d <= bestKm) {
      best = p;
      bestKm = d;
    }
  }
  return best;
}

/** Ближайший маршрут (по трассе дуги на земле) в пределах maxKm. */
export function nearestRoute(
  at: LatLon,
  routes: GlobeRoute[],
  maxKm: number,
): GlobeRoute | undefined {
  let best: GlobeRoute | undefined;
  let bestKm = maxKm;
  for (const r of routes) {
    const pts = greatCircle({ lat: r.a.lat, lon: r.a.lng }, { lat: r.b.lat, lon: r.b.lng }, 48);
    for (const p of pts) {
      const d = haversineKm(at, p);
      if (d < bestKm) {
        best = r;
        bestKm = d;
      }
    }
  }
  return best;
}
