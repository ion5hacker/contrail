// Чистая логика журнала: время, группировка, фильтры, мили.
import type { Flight } from "../data/flights";
import { zonedToUtc } from "./geo";

export const CABINS = ["economy", "premium", "business", "first"] as const;
export const STATUSES = ["planned", "flown", "cancelled"] as const;
export const MILES = ["none", "not_claimed", "claimed", "credited"] as const;
export type Cabin = (typeof CABINS)[number];
export type FlightStatus = (typeof STATUSES)[number];
export type MilesStatus = (typeof MILES)[number];

const safeUtc = (local: string, tz: string | null) => {
  try {
    return zonedToUtc(local, tz || "UTC");
  } catch {
    return zonedToUtc(local, "UTC");
  }
};

export const depUtc = (f: Pick<Flight, "dep_local" | "dep_tz">) => safeUtc(f.dep_local, f.dep_tz);
export const arrUtc = (f: Pick<Flight, "arr_local" | "arr_tz" | "dep_local" | "dep_tz">) =>
  f.arr_local ? safeUtc(f.arr_local, f.arr_tz) : depUtc(f);

export const isUpcoming = (f: Flight, now: number) => depUtc(f) > now;
export const flightCode = (f: Pick<Flight, "marketing_airline" | "marketing_flight_no">) =>
  `${f.marketing_airline} ${f.marketing_flight_no}`;
export const year = (f: Pick<Flight, "dep_local">) => Number(f.dep_local.slice(0, 4));
/** Авиакомпания, которая фактически выполняла рейс. */
export const airlineOf = (f: Pick<Flight, "operating_airline" | "marketing_airline">) =>
  f.operating_airline || f.marketing_airline;

/** Ближайший не отменённый рейс в будущем. */
export function nextFlight(list: Flight[], now: number): Flight | undefined {
  return list
    .filter((f) => f.status !== "cancelled" && isUpcoming(f, now))
    .sort((a, b) => depUtc(a) - depUtc(b))[0];
}

export type YearGroup = { year: number; flights: Flight[]; km: number; count: number };

/** Предстоящие (по возрастанию) и прошедшие по годам (новые сверху). */
export function groupFlights(list: Flight[], now: number) {
  const upcoming = list.filter((f) => isUpcoming(f, now)).sort((a, b) => depUtc(a) - depUtc(b));
  const past = list.filter((f) => !isUpcoming(f, now)).sort((a, b) => depUtc(b) - depUtc(a));
  const years: YearGroup[] = [];
  for (const f of past) {
    const y = year(f);
    let g = years.at(-1);
    if (!g || g.year !== y) {
      g = { year: y, flights: [], km: 0, count: 0 };
      years.push(g);
    }
    g.flights.push(f);
    if (f.status !== "cancelled") {
      g.count++;
      g.km += f.distance_km ?? 0;
    }
  }
  return { upcoming, years };
}

export function countdown(ms: number) {
  const t = Math.max(0, Math.floor(ms / 60000));
  return { days: Math.floor(t / 1440), hours: Math.floor((t % 1440) / 60), minutes: t % 60 };
}

export type Filters = {
  year?: number;
  airline?: string;
  companion?: string;
  miles?: MilesStatus | "todo";
};

/** Прошедший, не отменённый рейс с незаявленными милями. */
export const needsMiles = (f: Flight, now: number) =>
  f.status !== "cancelled" && f.miles_status === "not_claimed" && !isUpcoming(f, now);

export function applyFilters(
  list: Flight[],
  fl: Filters,
  query: string,
  now: number,
  text: (f: Flight) => string = () => "",
): Flight[] {
  const q = query.trim().toLowerCase();
  return list.filter(
    (f) =>
      (fl.year === undefined || year(f) === fl.year) &&
      (!fl.airline || f.marketing_airline === fl.airline || f.operating_airline === fl.airline) &&
      (!fl.companion || f.companion_ids.includes(fl.companion)) &&
      (!fl.miles || (fl.miles === "todo" ? needsMiles(f, now) : f.miles_status === fl.miles)) &&
      (!q ||
        [
          f.dep_iata,
          f.arr_iata,
          flightCode(f),
          `${f.marketing_airline}${f.marketing_flight_no}`,
          f.seat ?? "",
          f.notes ?? "",
          f.aircraft ?? "",
          text(f),
        ]
          .join(" ")
          .toLowerCase()
          .includes(q)),
  );
}

export const distinct = <T>(xs: T[]) => [...new Set(xs)];

/** Крайний срок заявки миль: дата вылета + окно программы. */
export function claimDeadline(f: Flight, windowDays: number | undefined): number | undefined {
  return windowDays ? depUtc(f) + windowDays * 86400000 : undefined;
}
