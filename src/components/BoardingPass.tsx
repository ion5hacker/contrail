import { Link } from "@tanstack/react-router";
import { Plane } from "lucide-react";
import type { Flight } from "../data/flights";
import { useAirlines, useAirports } from "../data/queries";
import { flightCode } from "../lib/flights";
import { type DistanceUnit, dayShift, formatDistance } from "../lib/geo";
import { formatDuration, formatLocalDate, localTime, m, useLocale } from "../lib/i18n";
import { airlineLabel, airportLabel } from "../lib/reference";

type Labels = Record<string, (() => string) | undefined>;
const pick = (map: Labels, k: string) => map[k]?.() ?? k;

export const cabinLabel = (c: string) =>
  pick(
    {
      economy: m.cabin_economy,
      premium: m.cabin_premium,
      business: m.cabin_business,
      first: m.cabin_first,
    },
    c,
  );

export const milesLabel = (s: string) =>
  pick(
    {
      none: m.miles_none,
      not_claimed: m.miles_not_claimed,
      claimed: m.miles_claimed,
      credited: m.miles_credited,
    },
    s,
  );

export const statusLabel = (s: string) =>
  pick({ planned: m.status_planned, flown: m.status_flown, cancelled: m.status_cancelled }, s);

/** Подписи рейса на языке интерфейса (города, авиакомпания). */
export function useFlightLabels(f: Flight) {
  const locale = useLocale();
  const ap = useAirports().data;
  const al = useAirlines().data;
  const dep = ap?.get(f.dep_iata);
  const arr = ap?.get(f.arr_iata);
  const airline = al?.get(f.marketing_airline);
  return {
    dep,
    arr,
    depCity: dep ? airportLabel(dep, locale).city : "",
    arrCity: arr ? airportLabel(arr, locale).city : "",
    depName: dep ? airportLabel(dep, locale).name : "",
    arrName: arr ? airportLabel(arr, locale).name : "",
    airline: airline ? airlineLabel(airline, locale) : f.marketing_airline,
  };
}

export function Chip({
  tone = "muted",
  children,
}: {
  tone?: "muted" | "warn" | "bad" | "ok";
  children: string;
}) {
  const c = {
    muted: "border-line text-muted",
    warn: "border-amber-400/50 text-amber-500",
    bad: "border-red-400/50 text-red-400",
    ok: "border-emerald-400/50 text-emerald-500",
  }[tone];
  return (
    <span className={`shrink-0 rounded-pill border px-2 py-0.5 text-[11px] font-medium ${c}`}>
      {children}
    </span>
  );
}

export function BoardingPass({ f, unit, todo }: { f: Flight; unit: DistanceUnit; todo?: boolean }) {
  const locale = useLocale();
  const l = useFlightLabels(f);
  const shift = f.arr_local ? dayShift(f.dep_local, f.arr_local) : 0;
  const cancelled = f.status === "cancelled";
  return (
    <Link
      to="/flights/$id"
      params={{ id: f.id }}
      // на десктопе открытая карточка подсвечена в списке слева
      activeProps={{ className: "ring-2 ring-accent", "aria-current": "page" }}
      className={`cv-auto glass block overflow-hidden rounded-card shadow-card transition-transform active:scale-[0.985] lg:hover:-translate-y-0.5 ${
        cancelled ? "opacity-60" : ""
      }`}
    >
      <div className="flex items-center gap-2 px-4 pt-3.5">
        <span className="font-mono text-sm font-semibold text-accent">{flightCode(f)}</span>
        <span className="min-w-0 flex-1 truncate text-sm text-muted">{l.airline}</span>
        {cancelled && <Chip tone="bad">{m.status_cancelled()}</Chip>}
        {todo && <Chip tone="warn">{m.miles_not_claimed()}</Chip>}
      </div>
      <div className="flex items-center gap-3 px-4 pt-2 pb-3">
        <div className="min-w-0 flex-1">
          <p
            className={`font-mono text-3xl font-bold tracking-tight ${cancelled ? "line-through" : ""}`}
          >
            {f.dep_iata}
          </p>
          <p className="truncate text-sm text-muted">{l.depCity}</p>
          <p className="font-mono text-sm">{localTime(f.dep_local)}</p>
        </div>
        <div className="flex flex-col items-center gap-1 text-muted">
          <div className="flex items-center gap-1">
            <span className="h-px w-6 border-t border-dashed border-current" />
            <Plane size={16} className="text-accent" />
            <span className="h-px w-6 border-t border-dashed border-current" />
          </div>
          {f.duration_min ? (
            <span className="text-[11px]">{formatDuration(f.duration_min, locale)}</span>
          ) : null}
        </div>
        <div className="min-w-0 flex-1 text-right">
          <p
            className={`font-mono text-3xl font-bold tracking-tight ${cancelled ? "line-through" : ""}`}
          >
            {f.arr_iata}
          </p>
          <p className="truncate text-sm text-muted">{l.arrCity}</p>
          <p className="font-mono text-sm">
            {localTime(f.arr_local)}
            {shift ? (
              <sup className="ml-0.5 text-accent2">{shift > 0 ? `+${shift}` : shift}</sup>
            ) : null}
          </p>
        </div>
      </div>
      <div className="relative border-t border-dashed border-line">
        <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full bg-bg" />
        <span className="absolute -top-2.5 -right-2.5 size-5 rounded-full bg-bg" />
      </div>
      <div className="flex items-center gap-3 px-4 py-2.5 text-sm text-muted">
        <span className="flex-1">
          {formatLocalDate(f.dep_local, { dateStyle: "medium" }, locale)}
        </span>
        <span>{cabinLabel(f.cabin)}</span>
        {f.seat && <span className="font-mono">{f.seat}</span>}
        {f.distance_km ? <span>{formatDistance(f.distance_km, unit, locale)}</span> : null}
      </div>
    </Link>
  );
}
