import { Link } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import type { Flight } from "../data/flights";
import { countdown, depUtc, flightCode } from "../lib/flights";
import { formatLocalDate, localTime, m, useLocale } from "../lib/i18n";
import { useFlightLabels } from "./BoardingPass";

/** Карточка ближайшего рейса с обратным отсчётом (обновление раз в 30 с). */
export function NextFlight({ f }: { f: Flight }) {
  const locale = useLocale();
  const l = useFlightLabels(f);
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const t = setInterval(() => setNow(Date.now()), 30_000);
    return () => clearInterval(t);
  }, []);
  const c = countdown(depUtc(f) - now);
  const cell = (v: number, label: string) => (
    <div className="flex flex-col items-center">
      <span className="font-mono text-3xl font-bold tabular-nums">{v}</span>
      <span className="text-[11px] text-on-accent/80 uppercase">{label}</span>
    </div>
  );
  return (
    <Link
      to="/flights/$id"
      params={{ id: f.id }}
      className="mb-5 block rounded-card bg-linear-to-br from-accent to-accent2 p-4 text-on-accent shadow-card active:scale-[0.985] transition-transform"
    >
      <p className="text-xs font-semibold uppercase tracking-wider opacity-80">{m.nextFlight()}</p>
      <div className="mt-1 flex items-baseline gap-2">
        <span className="font-mono text-2xl font-bold">
          {f.dep_iata} → {f.arr_iata}
        </span>
        <span className="truncate text-sm opacity-80">
          {l.depCity} — {l.arrCity}
        </span>
      </div>
      <p className="text-sm opacity-80">
        {flightCode(f)} · {formatLocalDate(f.dep_local, { dateStyle: "medium" }, locale)},{" "}
        {localTime(f.dep_local)}
      </p>
      <div className="mt-3 grid grid-cols-3 rounded-2xl bg-black/10 py-2">
        {cell(c.days, m.cdDays())}
        {cell(c.hours, m.cdHours())}
        {cell(c.minutes, m.cdMinutes())}
      </div>
    </Link>
  );
}
