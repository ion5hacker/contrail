// Экран «Статистика» (lazy-чанк): период, ключевые цифры split-flap, Земля/Луна, рекорды,
// по годам/месяцам, топы, классы, CO₂; достижения; вкладки «Паспорт» и «Мили»; вход в «Итоги года».
import { Link } from "@tanstack/react-router";
import { ChevronRight, Sparkles } from "lucide-react";
import { lazy, type ReactNode, Suspense, useMemo, useState } from "react";
import { Achievements } from "../components/Achievements";
import { cabinLabel } from "../components/BoardingPass";
import {
  BarList,
  type Column,
  ColumnChart,
  Meter,
  SegmentedBar,
  SLOT_COLORS,
} from "../components/charts";
import { FilterChip } from "../components/FilterChip";
import { Segmented } from "../components/forms";
import { MilesPanel } from "../components/MilesPanel";
import { Screen } from "../components/Screen";
import { SplitFlap } from "../components/SplitFlap";
import { ErrorCard, Skeleton } from "../components/States";
import type { Flight } from "../data/flights";
import { useAirlines, useAirports, useCompanions, useFlights, useLoyalty } from "../data/queries";
import { useUnit } from "../data/useProfile";
import { flightCode, needsMiles } from "../lib/flights";
import { formatDistance, KM_PER_MI } from "../lib/geo";
import { countryName, formatDate, formatLocalDate, formatNumber, m, useLocale } from "../lib/i18n";
import { localToday, type Period, periodLabel, periodRange } from "../lib/period";
import { airlineLabel, airportLabel } from "../lib/reference";
import {
  type Bucket,
  byMonth,
  byYear,
  EARTH_KM,
  flagEmoji,
  type Leg,
  MOON_KM,
  passport,
  reviewYears,
  type Summary,
  selectLegs,
  summarize,
} from "../lib/stats";
import { createStore, useStore } from "../lib/store";

const YearReview = lazy(() => import("../components/YearReview"));

// ===== настройки экрана: вне компонента и в localStorage =====
type Tab = "overview" | "passport" | "miles";
type Metric = "flights" | "km" | "hours";
type Settings = { period: Period; tab: Tab; metric: Metric };
const KEY = "contrail.stats";
function load(): Settings {
  const d: Settings = { period: { preset: "all" }, tab: "overview", metric: "flights" };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return {
      period: s.period?.preset ? s.period : d.period,
      tab: s.tab === "passport" || s.tab === "miles" ? s.tab : "overview",
      metric: s.metric === "km" || s.metric === "hours" ? s.metric : "flights",
    };
  } catch {
    return d;
  }
}
export const statsSettings = createStore<Settings>(load());
statsSettings.subscribe(() => localStorage.setItem(KEY, JSON.stringify(statsSettings.get())));
const set = (p: Partial<Settings>) => statsSettings.set({ ...statsSettings.get(), ...p });

const NO_FLIGHTS: Flight[] = [];
const TABS = ["overview", "passport", "miles"] as const;

export function Stats() {
  const locale = useLocale();
  const st = useStore(statsSettings);
  const fq = useFlights();
  const ap = useAirports().data;
  const programs = useLoyalty().data ?? [];
  const all = fq.data ?? NO_FLIGHTS;
  const [now] = useState(() => Date.now());
  const today = localToday();
  const [review, setReview] = useState<number | null>(null);

  const whole = useMemo(() => (ap ? selectLegs(all, {}, ap.get, now) : null), [all, ap, now]);
  const range = periodRange(st.period, today);
  const rangeKey = `${range.from}|${range.to}`;
  // biome-ignore lint/correctness/useExhaustiveDependencies: границы периода сравниваются по rangeKey
  const sel = useMemo(
    () => (ap ? selectLegs(all, range, ap.get, now) : null),
    [all, ap, now, rangeKey],
  );
  const summary = useMemo(() => (sel ? summarize(sel.legs) : null), [sel]);
  const years = useMemo(() => (whole ? reviewYears(whole.legs) : []), [whole]);
  const todo = all.filter((f) => needsMiles(f, now)).length;

  // год итогов: выбранный в периоде, иначе последний с рейсами
  const periodYear =
    range.from && range.to && range.from.slice(0, 4) === range.to.slice(0, 4)
      ? Number(range.from.slice(0, 4))
      : undefined;
  const reviewYear = periodYear && years.includes(periodYear) ? periodYear : years[0];

  const tabLabel = (t: Tab) =>
    t === "overview"
      ? m.statsOverview()
      : t === "passport"
        ? m.statsPassport()
        : todo
          ? `${m.miles()} · ${todo}`
          : m.miles();

  const presets = [
    { v: "all", label: m.periodAll() },
    ...years.map((y) => ({ v: `y${y}`, label: String(y) })),
    { v: "custom", label: m.periodCustom() },
  ];
  const presetValue =
    st.period.preset === "custom"
      ? "custom"
      : st.period.preset === "all"
        ? "all"
        : `y${periodYear ?? ""}`;

  const loading = fq.isPending || (!ap && !fq.isError);

  return (
    <Screen title={m.tabStats()} width="wide">
      <div className="mb-4">
        <Segmented
          value={st.tab}
          options={TABS}
          label={tabLabel}
          onChange={(tab) => set({ tab })}
        />
      </div>

      {fq.isError && !fq.data && <ErrorCard onRetry={() => fq.refetch()} />}
      {loading && <Skeleton rows={3} height="h-24" />}

      {st.tab === "miles" && fq.data && <MilesPanel flights={all} programs={programs} />}

      {st.tab !== "miles" &&
        sel &&
        summary &&
        whole &&
        (all.length === 0 ? (
          <EmptyAll />
        ) : (
          <>
            {/* фильтр периода — один ряд над всем, что он задаёт */}
            <div className="no-scrollbar -mx-5 mb-3 flex gap-2 overflow-x-auto px-5">
              <FilterChip
                label={st.period.preset === "all" ? m.period() : periodLabel(st.period, today)}
                active={st.period.preset !== "all"}
                value={presetValue}
                onChange={(v) => {
                  if (v === "all") set({ period: { preset: "all" } });
                  else if (v === "custom") {
                    const y = today.slice(0, 4);
                    set({
                      period: {
                        preset: "custom",
                        from: st.period.from ?? `${y}-01-01`,
                        to: st.period.to ?? today,
                      },
                    });
                  } else set({ period: { preset: "year", year: Number(v.slice(1)) } });
                }}
                options={presets}
              />
            </div>
            {st.period.preset === "custom" && (
              <div className="glass mb-3 flex items-center gap-2 rounded-card px-3 py-2 text-sm">
                <label className="flex flex-1 items-center gap-2">
                  <span className="text-muted">{m.periodFrom()}</span>
                  <input
                    type="date"
                    className="min-w-0 flex-1 bg-transparent"
                    value={st.period.from ?? ""}
                    onChange={(e) => set({ period: { ...st.period, from: e.target.value } })}
                  />
                </label>
                <label className="flex flex-1 items-center gap-2">
                  <span className="text-muted">{m.periodTo()}</span>
                  <input
                    type="date"
                    className="min-w-0 flex-1 bg-transparent"
                    value={st.period.to ?? ""}
                    onChange={(e) => set({ period: { ...st.period, to: e.target.value } })}
                  />
                </label>
              </div>
            )}

            {st.tab === "overview" && (
              <>
                {reviewYear && (
                  <button
                    type="button"
                    onClick={() => setReview(reviewYear)}
                    className="mb-4 flex w-full items-center gap-3 rounded-card bg-linear-to-br from-accent to-accent2 p-4 text-left text-on-accent shadow-card active:scale-[0.99] transition-transform"
                  >
                    <Sparkles size={26} className="shrink-0" />
                    <span className="min-w-0 flex-1">
                      <span className="block text-lg font-bold">
                        {m.yearReviewTitle({ year: reviewYear })}
                      </span>
                      <span className="block text-sm opacity-80">{m.reviewCta()}</span>
                    </span>
                    <ChevronRight size={22} className="shrink-0" />
                  </button>
                )}
                {/* достижения — за всё время, не зависят от периода */}
                <Achievements legs={whole.legs} />
                {sel.legs.length === 0 ? (
                  <p className="glass rounded-card p-5 text-center text-muted">
                    {m.statsEmptyPeriod()}
                  </p>
                ) : (
                  <Overview
                    s={summary}
                    legs={sel.legs}
                    single={periodYear}
                    metric={st.metric}
                    locale={locale}
                  />
                )}
                {sel.upcoming > 0 && (
                  <p className="mt-4 px-1 text-sm text-muted">
                    {m.statsUpcoming({ count: sel.upcoming })}
                  </p>
                )}
              </>
            )}

            {st.tab === "passport" && (
              <Passport legs={sel.legs} allLegs={whole.legs} isAll={st.period.preset === "all"} />
            )}
          </>
        ))}

      {review !== null && whole && (
        <Suspense fallback={null}>
          <YearReview
            legs={whole.legs}
            years={years}
            year={review}
            onYear={setReview}
            onClose={() => setReview(null)}
          />
        </Suspense>
      )}
    </Screen>
  );
}

function EmptyAll() {
  return (
    <div className="glass flex flex-col items-center gap-3 rounded-card p-6 text-center">
      <p className="text-muted">{m.statsEmpty()}</p>
      <Link
        to="/import"
        className="rounded-pill bg-linear-to-r from-accent to-accent2 px-5 py-3 font-semibold text-on-accent"
      >
        {m.flightsEmptyCta()}
      </Link>
    </div>
  );
}

function Card({ title, children, note }: { title: string; children: ReactNode; note?: string }) {
  return (
    <section className="glass mb-4 rounded-card p-4">
      <h2 className="mb-3 text-sm font-medium text-muted">{title}</h2>
      {children}
      {note && <p className="mt-3 text-xs text-muted">{note}</p>}
    </section>
  );
}

function Tile({ value, label, sub }: { value: string; label: string; sub?: string }) {
  return (
    <div className="glass min-w-0 rounded-card p-3.5">
      <SplitFlap value={value} className="text-[26px] font-bold leading-tight" />
      <div className="mt-1 truncate text-sm text-muted">{label}</div>
      {sub && <div className="truncate text-xs text-muted">{sub}</div>}
    </div>
  );
}

const fmt1 = (x: number, locale: string) =>
  new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(x);

function Overview({
  s,
  legs,
  single,
  metric,
  locale,
}: {
  s: Summary;
  legs: Leg[];
  single?: number;
  metric: Metric;
  locale: string;
}) {
  const unit = useUnit();
  const ap = useAirports().data;
  const al = useAirlines().data;
  const companions = useCompanions().data ?? [];
  const dist = (km: number) => Math.round(unit === "mi" ? km / KM_PER_MI : km);
  const hours = Math.round(s.minutes / 60);
  const city = (iata: string) => {
    const a = ap?.get(iata);
    return a ? airportLabel(a, locale).city : iata;
  };

  // ===== ряд по времени: один год — по месяцам, иначе по годам =====
  const ys = new Set(legs.map((l) => l.f.dep_local.slice(0, 4)));
  const monthly = single !== undefined || ys.size === 1;
  const buckets: Bucket[] = monthly ? byMonth(legs, single ?? Number([...ys][0])) : byYear(legs);
  const monthName = (mo: number, style: "narrow" | "long") =>
    formatDate(Date.UTC(2024, mo - 1, 15), { month: style, timeZone: "UTC" }, locale as never);
  const metricValue = (b: Bucket) =>
    metric === "km" ? dist(b.km) : metric === "hours" ? Math.round(b.minutes / 60) : b.flights;
  const unitShort = unit === "mi" ? m.miShort() : m.kmShort();
  const metricText = (v: number) =>
    metric === "km"
      ? `${formatNumber(v)} ${unitShort}`
      : metric === "hours"
        ? m.hoursShort({ h: formatNumber(v) })
        : formatNumber(v);
  const columns: Column[] = buckets.map((b) => ({
    key: String(b.key),
    axis: monthly
      ? monthName(b.key, "narrow")
      : buckets.length > 6
        ? `’${String(b.key).slice(2)}`
        : String(b.key),
    value: metricValue(b),
    title: monthly ? monthName(b.key, "long") : String(b.key),
    text: metricText(metricValue(b)),
    detail:
      metric === "flights"
        ? formatDistance(b.km, unit, locale)
        : m.flightsCount({ count: b.flights }),
  }));

  // ===== Земля и Луна =====
  const laps = Math.floor(s.aroundEarth);
  const toNext = EARTH_KM * (laps + 1) - s.km;
  const moonX = s.km / MOON_KM;

  const recordRow = (title: string, l: Leg | undefined) =>
    l && (
      <Link to="/flights/$id" params={{ id: l.f.id }} className="flex items-center gap-3 py-2.5">
        <span className="min-w-0 flex-1">
          <span className="block text-xs text-muted">{title}</span>
          <span className="block truncate">
            <span className="font-mono font-semibold">
              {l.f.dep_iata} → {l.f.arr_iata}
            </span>{" "}
            <span className="text-muted">
              · {city(l.f.dep_iata)} — {city(l.f.arr_iata)}
            </span>
          </span>
          <span className="block truncate text-xs text-muted">
            {formatLocalDate(l.f.dep_local, { dateStyle: "medium" }, locale as never)} ·{" "}
            {flightCode(l.f)}
          </span>
        </span>
        <span className="shrink-0 text-right font-semibold">
          {formatDistance(l.km, unit, locale)}
        </span>
      </Link>
    );

  const co2t = s.co2Kg / 1000;

  return (
    <>
      <div className="mb-4 grid grid-cols-2 gap-3 lg:grid-cols-3">
        <Tile value={formatNumber(s.flights)} label={m.statsFlights({ count: s.flights })} />
        <Tile
          value={formatNumber(dist(s.km))}
          label={(unit === "mi" ? m.statsMiles : m.statsKm)({ count: dist(s.km) })}
        />
        <Tile
          value={formatNumber(hours)}
          label={m.statsHours({ count: hours })}
          sub={
            s.minutes >= 1440
              ? m.statsDays({ x: fmt1(s.minutes / 1440, locale) })
              : s.estimated
                ? m.statsEstimated()
                : undefined
          }
        />
        <Tile value={formatNumber(s.airports)} label={m.statsAirports({ count: s.airports })} />
        <Tile value={formatNumber(s.countries)} label={m.statsCountries({ count: s.countries })} />
        <Tile value={formatNumber(s.airlines)} label={m.statsAirlines({ count: s.airlines })} />
      </div>

      {/* на десктопе карточки — в две колонки */}
      <div className="stats-columns">
        <Card title={m.statsSpace()}>
          <div className="flex flex-col gap-4">
            <div>
              <div className="mb-1.5 flex items-baseline gap-2">
                <span className="text-2xl" aria-hidden="true">
                  🌍
                </span>
                <span className="flex-1 font-semibold">
                  {m.aroundEarth({ x: fmt1(s.aroundEarth, locale) })}
                </span>
              </div>
              <Meter ratio={s.aroundEarth - laps} label={m.statsLap({ n: laps + 1 })} />
              <p className="mt-1 text-xs text-muted">
                {m.statsToNextLap({ dist: formatDistance(toNext, unit, locale), n: laps + 1 })}
              </p>
            </div>
            <div>
              <div className="mb-1.5 flex items-baseline gap-2">
                <span className="text-2xl" aria-hidden="true">
                  🌙
                </span>
                <span className="flex-1 font-semibold">
                  {moonX >= 1
                    ? m.statsMoonTimes({ x: fmt1(moonX, locale) })
                    : m.statsMoonPct({ pct: fmt1(s.moonPct, locale) })}
                </span>
              </div>
              <Meter ratio={moonX} label={m.statsMoonLabel()} />
            </div>
          </div>
        </Card>

        <Card title={m.statsRecords()}>
          <div className="flex flex-col divide-y divide-line">
            {recordRow(m.statsLongest(), s.longest)}
            {s.shortest !== s.longest && recordRow(m.statsShortest(), s.shortest)}
            {s.topRoute && s.topRoute.count > 1 && (
              <div className="flex items-center gap-3 py-2.5">
                <span className="min-w-0 flex-1">
                  <span className="block text-xs text-muted">{m.statsTopRoute()}</span>
                  <span className="block truncate">
                    <span className="font-mono font-semibold">
                      {s.topRoute.a} ⇄ {s.topRoute.b}
                    </span>{" "}
                    <span className="text-muted">
                      · {city(s.topRoute.a)} — {city(s.topRoute.b)}
                    </span>
                  </span>
                </span>
                <span className="shrink-0 font-semibold">
                  {m.statsTimes({ count: s.topRoute.count })}
                </span>
              </div>
            )}
          </div>
        </Card>

        <Card title={monthly ? m.statsByMonth() : m.statsByYear()}>
          <div className="mb-3">
            <Segmented
              value={metric}
              options={["flights", "km", "hours"] as const}
              label={(v) =>
                v === "flights"
                  ? m.statsMetricFlights()
                  : v === "km"
                    ? unitShort
                    : m.statsMetricHours()
              }
              onChange={(v) => set({ metric: v })}
            />
          </div>
          <div className="pt-14">
            {/* новый ряд — новое состояние (выбранный столбец не переносится) */}
            <ColumnChart
              key={columns.map((c) => c.key).join()}
              data={columns}
              label={monthly ? m.statsByMonth() : m.statsByYear()}
            />
          </div>
        </Card>

        {s.topAirports.length > 0 && (
          <Card title={m.statsTopAirports()}>
            <BarList
              rows={s.topAirports.map((r) => {
                const a = ap?.get(r.key);
                const l = a ? airportLabel(a, locale) : undefined;
                return {
                  key: r.key,
                  label: (
                    <>
                      <span className="font-mono font-semibold">{r.key}</span>{" "}
                      {l && <span className="text-muted">{l.city}</span>}
                    </>
                  ),
                  sub: a ? countryName(a.country) : undefined,
                  value: r.count,
                  text: formatNumber(r.count),
                };
              })}
            />
          </Card>
        )}

        {s.topAirlines.length > 0 && (
          <Card title={m.statsTopAirlines()}>
            <BarList
              rows={s.topAirlines.map((r) => {
                const a = al?.get(r.key);
                return {
                  key: r.key,
                  label: (
                    <>
                      <span className="font-mono font-semibold">{r.key}</span>{" "}
                      <span className="text-muted">{a ? airlineLabel(a, locale) : ""}</span>
                    </>
                  ),
                  value: r.count,
                  text: formatNumber(r.count),
                };
              })}
            />
          </Card>
        )}

        {s.topCompanions.some((r) => companions.some((c) => c.id === r.key)) && (
          <Card title={m.statsTopCompanions()}>
            <BarList
              rows={s.topCompanions.flatMap((r) => {
                const c = companions.find((x) => x.id === r.key);
                return c
                  ? [
                      {
                        key: r.key,
                        label: c.name,
                        value: r.count,
                        text: formatNumber(r.count),
                        wrap: (body: ReactNode) => (
                          <Link to="/companions/$id" params={{ id: c.id }} className="block">
                            {body}
                          </Link>
                        ),
                      },
                    ]
                  : [];
              })}
            />
          </Card>
        )}

        {s.cabins.length > 0 && (
          <Card title={m.cabin()}>
            <SegmentedBar
              label={s.cabins.map((c) => `${cabinLabel(c.key)}: ${c.count}`).join(", ")}
              parts={s.cabins.map((c) => ({
                key: c.key,
                value: c.count,
                color: cabinColor(c.key),
              }))}
            />
            <ul className="mt-3 flex flex-col gap-1.5 text-sm">
              {s.cabins.map((c) => (
                <li key={c.key} className="flex items-center gap-2">
                  <span
                    className="size-2.5 shrink-0 rounded-full"
                    style={{ background: cabinColor(c.key) }}
                  />
                  <span className="flex-1">{cabinLabel(c.key)}</span>
                  <span className="tabular-nums">{formatNumber(c.count)}</span>
                  <span className="w-12 text-right text-muted tabular-nums">
                    {Math.round((c.count / s.flights) * 100)}%
                  </span>
                </li>
              ))}
            </ul>
          </Card>
        )}

        <Card title={m.statsCo2()} note={m.statsCo2Note()}>
          <p className="text-2xl font-bold">
            ≈ {co2t >= 10 ? formatNumber(Math.round(co2t)) : fmt1(co2t, locale)} {m.statsTonnes()}
          </p>
          <p className="text-sm text-muted">
            {m.statsCo2PerFlight({
              kg: formatNumber(Math.round(s.co2Kg / Math.max(1, s.flights))),
            })}
          </p>
        </Card>
      </div>
    </>
  );
}

const CABIN_ORDER = ["economy", "premium", "business", "first"];
const cabinColor = (c: string) =>
  SLOT_COLORS[Math.max(0, CABIN_ORDER.indexOf(c))] ?? "var(--series-1)";

function Passport({ legs, allLegs, isAll }: { legs: Leg[]; allLegs: Leg[]; isAll: boolean }) {
  const locale = useLocale();
  const list = useMemo(() => passport(legs, allLegs), [legs, allLegs]);
  const fresh = list.filter((c) => c.isNew).length;
  if (!list.length)
    return <p className="glass rounded-card p-5 text-center text-muted">{m.statsEmptyPeriod()}</p>;
  return (
    <>
      <div className="mb-4 flex items-baseline gap-3 px-1">
        <SplitFlap value={formatNumber(list.length)} className="text-4xl font-bold" />
        <span className="text-muted">
          {m.statsCountries({ count: list.length })}
          {!isAll && fresh > 0 && ` · ${m.statsNewCount({ count: fresh })}`}
        </span>
      </div>
      <ul className="grid grid-cols-2 gap-3">
        {list.map((c) => (
          <li key={c.country}>
            <Link
              to="/flights/$id"
              params={{ id: c.first.id }}
              className="glass relative flex h-full flex-col rounded-card p-3.5"
              aria-label={`${countryName(c.country, locale)}: ${m.statsFirstVisit({
                date: formatLocalDate(c.first.dep_local, { dateStyle: "medium" }, locale),
              })}`}
            >
              <span className="text-4xl leading-none" aria-hidden="true">
                {flagEmoji(c.country)}
              </span>
              <span className="mt-2 truncate font-semibold">{countryName(c.country, locale)}</span>
              <span className="text-xs text-muted">
                {m.statsFirstVisit({
                  date: formatLocalDate(
                    c.first.dep_local,
                    { month: "short", year: "numeric" },
                    locale,
                  ),
                })}
              </span>
              <span className="mt-auto pt-1 text-xs text-muted">
                {m.flightsCount({ count: c.flights })} · {c.airports.join(", ")}
              </span>
              {!isAll && c.isNew && (
                <span className="absolute top-3 right-3 rounded-pill bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">
                  {m.statsNew()}
                </span>
              )}
            </Link>
          </li>
        ))}
      </ul>
    </>
  );
}
