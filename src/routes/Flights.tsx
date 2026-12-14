import { Link, Outlet } from "@tanstack/react-router";
import { BadgeAlert, MousePointerClick, Plus, Search, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo } from "react";
import { BoardingPass, milesLabel } from "../components/BoardingPass";
import { flightSearch, listedFlights } from "../components/Desktop";
import { FilterChip } from "../components/FilterChip";
import { openFlightForm } from "../components/forms";
import { NextFlight } from "../components/NextFlight";
import { iconBtn, Screen } from "../components/Screen";
import { ErrorCard, Skeleton } from "../components/States";
import type { Flight } from "../data/flights";
import { useAirlines, useAirports, useCompanions, useFlights } from "../data/queries";
import { useUnit } from "../data/useProfile";
import {
  applyFilters,
  distinct,
  type Filters,
  groupFlights,
  MILES,
  needsMiles,
  nextFlight,
  year,
} from "../lib/flights";
import { formatDistance } from "../lib/geo";
import { m, useLocale } from "../lib/i18n";
import { useDesktop } from "../lib/media";
import { airlineLabel } from "../lib/reference";
import { createStore, useStore } from "../lib/store";

/** Фильтры живут вне экрана — переживают переход в карточку и обратно. */
export const flightFilters = createStore<Filters>({});

function Section({ title, sub, children }: { title: string; sub?: string; children: ReactNode }) {
  return (
    <section className="mb-6">
      <div className="sticky top-0 z-[1] -mx-5 mb-2 flex items-baseline gap-2 bg-bg/80 px-6 py-1.5 backdrop-blur-md">
        <h2 className="text-lg font-semibold">{title}</h2>
        {sub && <span className="text-sm text-muted">{sub}</span>}
      </div>
      <div className="flex flex-col gap-3">{children}</div>
    </section>
  );
}

function Empty() {
  return (
    <div className="flex flex-1 flex-col items-center justify-center gap-6 pb-10 text-center">
      <svg viewBox="0 0 240 140" className="w-72 max-w-full" role="img" aria-label={m.flightArc()}>
        <defs>
          <linearGradient id="trail" x1="0" x2="1">
            <stop offset="0" stopColor="#38bdf8" stopOpacity="0" />
            <stop offset=".5" stopColor="#38bdf8" />
            <stop offset="1" stopColor="#f0abfc" />
          </linearGradient>
        </defs>
        <path
          d="M10 118H230"
          stroke="currentColor"
          className="text-muted"
          strokeOpacity=".4"
          strokeLinecap="round"
          strokeDasharray="2 7"
        />
        <path
          className="draw"
          d="M24 118 Q120 -20 216 56"
          fill="none"
          stroke="url(#trail)"
          strokeWidth="4"
          strokeLinecap="round"
        />
        <circle cx="216" cy="56" r="6" fill="#f0abfc" />
        <circle cx="24" cy="118" r="4" fill="#38bdf8" />
      </svg>
      <div>
        <h2 className="text-xl font-semibold">{m.flightsEmptyTitle()}</h2>
        <p className="mt-1 text-muted">{m.flightsEmptyText()}</p>
      </div>
      <div className="flex flex-col items-center gap-3">
        <Link
          to="/import"
          className="rounded-pill bg-linear-to-r from-accent to-accent2 px-6 py-3.5 font-semibold text-on-accent shadow-card active:scale-95 transition-transform"
        >
          {m.flightsEmptyCta()}
        </Link>
        <button type="button" onClick={() => openFlightForm()} className="py-2 text-accent">
          {m.addManually()}
        </button>
      </div>
    </div>
  );
}

/** Журнал: на телефоне — список или карточка; на десктопе — список слева, карточка справа. */
export function FlightsShell() {
  const desktop = useDesktop();
  const empty = useFlights().data?.length === 0;
  if (!desktop || empty) return <Outlet />;
  return (
    <div className="flex h-full">
      <div className="w-[min(30rem,42%)] shrink-0 border-r border-line">
        <Flights pane />
      </div>
      <div className="min-w-0 flex-1">
        <Outlet />
      </div>
    </div>
  );
}

export function FlightsIndex() {
  const desktop = useDesktop();
  const empty = useFlights().data?.length === 0;
  return desktop && !empty ? <SelectFlight /> : <Flights />;
}

function SelectFlight() {
  return (
    <div className="flex h-full flex-col items-center justify-center gap-4 p-10 text-center">
      <span className="grid size-16 place-items-center rounded-full bg-surface2 text-accent">
        <MousePointerClick size={28} />
      </span>
      <div>
        <h2 className="text-xl font-semibold">{m.selectFlightTitle()}</h2>
        <p className="mt-1 max-w-sm text-muted">{m.selectFlightText()}</p>
      </div>
    </div>
  );
}

export function Flights({ pane }: { pane?: boolean }) {
  const locale = useLocale();
  const unit = useUnit();
  const q = useFlights();
  const ap = useAirports().data;
  const al = useAirlines().data;
  const companions = useCompanions().data ?? [];
  const filters = useStore(flightFilters);
  const { open: searching, q: query } = useStore(flightSearch);
  const setQuery = (q: string) => flightSearch.set({ open: true, q });
  const now = Date.now();
  const flights = q.data ?? [];

  const text = useMemo(() => {
    if (!ap) return () => "";
    return (f: Flight) =>
      [f.dep_iata, f.arr_iata]
        .map((c) => ap.get(c))
        .flatMap((a) => (a ? [a.city, a.cityRu, a.cityJa, a.name, a.nameRu, a.nameJa] : []))
        .join(" ");
  }, [ap]);

  const shown = applyFilters(flights, filters, query, now, text);
  const groups = groupFlights(shown, now);
  const next = nextFlight(flights, now);
  const todo = flights.filter((f) => needsMiles(f, now)).length;
  const anyFilter = Object.values(filters).some((x) => x !== undefined) || !!query;
  const setF = (p: Partial<Filters>) => flightFilters.set({ ...filters, ...p });

  const years = distinct(flights.map(year)).sort((a, b) => b - a);
  const airlines = distinct(flights.map((f) => f.marketing_airline)).sort();
  const airlineName = (c: string) => {
    const a = al?.get(c);
    return a ? `${c} · ${airlineLabel(a, locale)}` : c;
  };
  const companionName = companions.find((c) => c.id === filters.companion)?.name;

  // порядок карточек на экране — для ↑ ↓ на десктопе
  const order = [...groups.upcoming, ...groups.years.flatMap((g) => g.flights)]
    .map((f) => f.id)
    .join(",");
  useEffect(() => listedFlights.set(order ? order.split(",") : []), [order]);

  return (
    <Screen
      title={m.tabFlights()}
      width={pane ? "pane" : "normal"}
      action={
        flights.length > 0 && (
          <>
            <button
              type="button"
              className={iconBtn}
              aria-label={m.searchFlights()}
              onClick={() => flightSearch.set({ open: !searching, q: "" })}
            >
              {searching ? <X size={20} /> : <Search size={20} />}
            </button>
            <button
              type="button"
              className={iconBtn}
              aria-label={m.addFlight()}
              onClick={() => openFlightForm()}
            >
              <Plus size={22} />
            </button>
          </>
        )
      }
    >
      {q.isPending && !q.isError && <Skeleton rows={4} />}
      {q.isError && !q.data && <ErrorCard onRetry={() => q.refetch()} />}
      {q.data && !flights.length && <Empty />}
      {flights.length > 0 && (
        <>
          {searching && (
            <input
              // biome-ignore lint/a11y/noAutofocus: открыто по нажатию на поиск
              autoFocus
              id="flight-search"
              type="search"
              className="mb-3 w-full rounded-2xl border border-line bg-surface2 px-4 py-3 text-base outline-none focus:border-accent"
              placeholder={m.searchFlights()}
              aria-label={m.searchFlights()}
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => e.key === "Escape" && flightSearch.set({ open: false, q: "" })}
            />
          )}
          {next && !anyFilter && <NextFlight f={next} />}
          {todo > 0 && filters.miles !== "todo" && (
            <button
              type="button"
              onClick={() => setF({ miles: "todo" })}
              className="mb-4 flex w-full items-center gap-3 rounded-card border border-amber-400/40 bg-amber-400/10 p-3.5 text-left"
            >
              <BadgeAlert size={22} className="shrink-0 text-amber-500" />
              <span className="flex-1 text-sm">{m.unclaimedBanner({ count: todo })}</span>
            </button>
          )}
          <div className="no-scrollbar -mx-5 mb-4 flex gap-2 overflow-x-auto px-5">
            <FilterChip
              label={filters.year?.toString() ?? m.allYears()}
              active={filters.year !== undefined}
              value={filters.year?.toString() ?? ""}
              onChange={(v) => setF({ year: v ? Number(v) : undefined })}
              options={[
                { v: "", label: m.allYears() },
                ...years.map((y) => ({ v: `${y}`, label: `${y}` })),
              ]}
            />
            <FilterChip
              label={filters.airline ?? m.allAirlines()}
              active={!!filters.airline}
              value={filters.airline ?? ""}
              onChange={(v) => setF({ airline: v || undefined })}
              options={[
                { v: "", label: m.allAirlines() },
                ...airlines.map((c) => ({ v: c, label: airlineName(c) })),
              ]}
            />
            {companions.length > 0 && (
              <FilterChip
                label={companionName ?? m.allCompanions()}
                active={!!filters.companion}
                value={filters.companion ?? ""}
                onChange={(v) => setF({ companion: v || undefined })}
                options={[
                  { v: "", label: m.allCompanions() },
                  ...companions.map((c) => ({ v: c.id, label: c.name })),
                ]}
              />
            )}
            <FilterChip
              label={
                filters.miles === "todo"
                  ? m.milesTodo()
                  : filters.miles
                    ? milesLabel(filters.miles)
                    : m.allMiles()
              }
              active={!!filters.miles}
              value={filters.miles ?? ""}
              onChange={(v) => setF({ miles: (v || undefined) as Filters["miles"] })}
              options={[
                { v: "", label: m.allMiles() },
                { v: "todo", label: m.milesTodo() },
                ...MILES.map((s) => ({ v: s, label: milesLabel(s) })),
              ]}
            />
            {anyFilter && (
              <button
                type="button"
                onClick={() => {
                  flightFilters.set({});
                  flightSearch.set({ ...flightSearch.get(), q: "" });
                }}
                className="shrink-0 px-2 text-sm text-accent"
              >
                {m.resetFilters()}
              </button>
            )}
          </div>
          {!shown.length && <p className="py-8 text-center text-muted">{m.noResults()}</p>}
          {groups.upcoming.length > 0 && (
            <Section title={m.upcoming()} sub={m.flightsCount({ count: groups.upcoming.length })}>
              {groups.upcoming.map((f) => (
                <BoardingPass key={f.id} f={f} unit={unit} />
              ))}
            </Section>
          )}
          {groups.years.map((g) => (
            <Section
              key={g.year}
              title={`${g.year}`}
              sub={`${m.flightsCount({ count: g.count })} · ${formatDistance(g.km, unit, locale)}`}
            >
              {g.flights.map((f) => (
                <BoardingPass key={f.id} f={f} unit={unit} todo={needsMiles(f, now)} />
              ))}
            </Section>
          ))}
        </>
      )}
    </Screen>
  );
}
