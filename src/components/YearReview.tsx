// «Итоги года»: полноэкранные карточки как сторис — свайп, касание слева/справа, автолистание
// (пауза удержанием), в конце — картинка 1080×1920 для «Поделиться».
import { Download, Share, X } from "lucide-react";
import { type ReactNode, useEffect, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useAirlines, useAirports, useCompanions } from "../data/queries";
import { useUnit } from "../data/useProfile";
import { formatDistance, KM_PER_MI } from "../lib/geo";
import { countryName, formatDate, formatNumber, m, useLocale } from "../lib/i18n";
import { useReducedMotion } from "../lib/motion";
import { airlineLabel, airportLabel } from "../lib/reference";
import { EARTH_KM, flagEmoji, type Leg, MOON_KM, yearReview } from "../lib/stats";
import { toast } from "../lib/store";
import { useResolvedTheme } from "../lib/theme";
import { Sheet } from "./Sheet";
import { SplitFlap } from "./SplitFlap";

const STEP_MS = 7000;
type Story = { status: "making" } | { status: "ready"; file: File; url: string };

/** Число листается split-flap, когда карточка на экране (при показе — заново). */
function Num({ v, on, className }: { v: string; on: boolean; className: string }) {
  return on ? (
    <SplitFlap value={v} className={className} />
  ) : (
    <span className={className}>{v}</span>
  );
}

export default function YearReview({
  legs,
  years,
  year,
  onYear,
  onClose,
}: {
  legs: Leg[];
  years: number[];
  year: number;
  onYear: (y: number) => void;
  onClose: () => void;
}) {
  const locale = useLocale();
  const unit = useUnit();
  const theme = useResolvedTheme();
  const reduced = useReducedMotion();
  const ap = useAirports().data;
  const al = useAirlines().data;
  const companions = useCompanions().data ?? [];
  const r = useMemo(() => yearReview(legs, year), [legs, year]);
  const s = r.summary;

  const dist = (km: number) => formatNumber(Math.round(unit === "mi" ? km / KM_PER_MI : km));
  const unitShort = unit === "mi" ? m.miShort() : m.kmShort();
  const fmt1 = (x: number) =>
    new Intl.NumberFormat(locale, { maximumFractionDigits: 1, minimumFractionDigits: 1 }).format(x);
  const city = (iata: string) => {
    const a = ap?.get(iata);
    return a ? airportLabel(a, locale).city : iata;
  };
  const month = (mo: number, style: "long" | "narrow" | "short") =>
    formatDate(Date.UTC(2024, mo - 1, 15), { month: style, timeZone: "UTC" }, locale);
  const topAirline = s.topAirlines[0];
  const topAirlineName = topAirline
    ? (() => {
        const a = al?.get(topAirline.key);
        return a ? airlineLabel(a, locale) : topAirline.key;
      })()
    : "";
  const topCompanion = s.topCompanions
    .map((c) => ({ ...c, name: companions.find((x) => x.id === c.key)?.name }))
    .find((c) => c.name);
  const hours = Math.round(s.minutes / 60);
  const route = (l: Leg) => `${l.f.dep_iata} → ${l.f.arr_iata}`;

  // ===== навигация =====
  const scroller = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [held, setHeld] = useState(false);
  const [story, setStory] = useState<Story | null>(null);
  // пока идёт программная прокрутка, промежуточные позиции не меняют текущую карточку
  const settling = useRef(0);
  const go = (i: number) => {
    const el = scroller.current;
    if (!el) return;
    const k = Math.max(0, Math.min(count - 1, i));
    settling.current = Date.now() + 700;
    el.scrollTo({ left: k * el.clientWidth, behavior: reduced ? "auto" : "smooth" });
    setIndex(k);
  };

  // ===== карточки =====
  const cards: { key: string; body: (on: boolean) => ReactNode }[] = [
    {
      key: "intro",
      body: (on) => (
        <>
          <p className="text-sm font-semibold tracking-[0.3em] text-accent">CONTRAIL</p>
          <h2 className="mt-3 text-5xl font-bold">{m.yearReviewTitle({ year })}</h2>
          <div className="mt-10">
            <Num v={formatNumber(s.flights)} on={on} className="text-7xl font-bold" />
            <p className="mt-2 text-xl text-muted">{m.statsFlights({ count: s.flights })}</p>
          </div>
          <p className="mt-8 text-lg">
            {m.reviewIntro({ dist: formatDistance(s.km, unit, locale) })}
          </p>
        </>
      ),
    },
    {
      key: "distance",
      body: (on) => (
        <>
          <p className="text-lg text-muted">{m.reviewFlew()}</p>
          <div className="mt-2">
            <Num v={dist(s.km)} on={on} className="text-6xl font-bold" />
            <span className="ml-2 text-2xl text-muted">{unitShort}</span>
          </div>
          <ul className="mt-10 flex flex-col gap-5 text-xl">
            <li>🌍 {m.aroundEarth({ x: fmt1(s.km / EARTH_KM) })}</li>
            <li>
              🌙{" "}
              {s.km >= MOON_KM
                ? m.statsMoonTimes({ x: fmt1(s.km / MOON_KM) })
                : m.statsMoonPct({ pct: fmt1(s.moonPct) })}
            </li>
            <li>
              ⏱ {m.reviewHours({ h: formatNumber(hours) })}
              {s.minutes >= 1440 && (
                <span className="text-muted"> · {m.statsDays({ x: fmt1(s.minutes / 1440) })}</span>
              )}
            </li>
          </ul>
        </>
      ),
    },
    {
      key: "places",
      body: (on) => (
        <>
          <div className="flex gap-10">
            <div>
              <Num v={formatNumber(s.airports)} on={on} className="text-6xl font-bold" />
              <p className="mt-1 text-lg text-muted">{m.statsAirports({ count: s.airports })}</p>
            </div>
            <div>
              <Num v={formatNumber(s.countries)} on={on} className="text-6xl font-bold" />
              <p className="mt-1 text-lg text-muted">{m.statsCountries({ count: s.countries })}</p>
            </div>
          </div>
          <p className="mt-8 flex flex-wrap gap-2 text-4xl leading-none" aria-hidden="true">
            {r.countries.slice(0, 24).map((c) => (
              <span key={c.country}>{flagEmoji(c.country)}</span>
            ))}
          </p>
          <p className="mt-8 text-lg">
            {r.newCountries.length
              ? m.reviewNewCountries({
                  list: r.newCountries.map((c) => countryName(c.country, locale)).join(", "),
                })
              : m.reviewNoNewCountries()}
          </p>
        </>
      ),
    },
    {
      key: "records",
      body: () => (
        <>
          <h2 className="text-3xl font-bold">{m.statsRecords()}</h2>
          <div className="mt-8 flex flex-col gap-7">
            {s.longest && (
              <div>
                <p className="text-muted">{m.statsLongest()}</p>
                <p className="mt-1 font-mono text-3xl font-bold">{route(s.longest)}</p>
                <p className="text-lg">
                  {city(s.longest.f.dep_iata)} — {city(s.longest.f.arr_iata)} ·{" "}
                  {formatDistance(s.longest.km, unit, locale)}
                </p>
              </div>
            )}
            {s.shortest && s.shortest !== s.longest && (
              <div>
                <p className="text-muted">{m.statsShortest()}</p>
                <p className="mt-1 font-mono text-2xl font-bold">{route(s.shortest)}</p>
                <p>{formatDistance(s.shortest.km, unit, locale)}</p>
              </div>
            )}
            {s.topRoute && s.topRoute.count > 1 && (
              <div>
                <p className="text-muted">{m.statsTopRoute()}</p>
                <p className="mt-1 font-mono text-2xl font-bold">
                  {s.topRoute.a} ⇄ {s.topRoute.b}
                </p>
                <p>{m.statsTimes({ count: s.topRoute.count })}</p>
              </div>
            )}
          </div>
        </>
      ),
    },
    {
      key: "months",
      body: () => {
        const max = Math.max(1, ...r.months.map((b) => b.flights));
        return (
          <>
            {r.busiestMonth && (
              <>
                <p className="text-lg text-muted">{m.reviewBusiest()}</p>
                <h2 className="mt-1 text-5xl font-bold capitalize">
                  {month(r.busiestMonth.key, "long")}
                </h2>
                <p className="mt-2 text-xl">{m.flightsCount({ count: r.busiestMonth.flights })}</p>
              </>
            )}
            <div
              className="mt-10 flex h-44 items-end gap-1.5"
              role="img"
              aria-label={r.months.map((b) => `${month(b.key, "short")}: ${b.flights}`).join(", ")}
            >
              {r.months.map((b) => (
                <div key={b.key} className="flex h-full flex-1 flex-col items-center justify-end">
                  <div
                    className="w-full max-w-6 rounded-t-[4px]"
                    style={{
                      height: `${(b.flights / max) * 100}%`,
                      minHeight: b.flights ? 3 : 0,
                      background: "var(--series-1)",
                    }}
                  />
                  <span className="mt-1.5 text-xs text-muted">{month(b.key, "narrow")}</span>
                </div>
              ))}
            </div>
            {r.first && (
              <p className="mt-8 text-muted">
                {m.reviewFirst({
                  route: route(r.first),
                  date: formatDate(`${r.first.f.dep_local.slice(0, 10)}T12:00:00Z`, {
                    day: "numeric",
                    month: "long",
                    timeZone: "UTC",
                  }),
                })}
              </p>
            )}
          </>
        );
      },
    },
    {
      key: "people",
      body: () => (
        <>
          {topAirline && (
            <>
              <p className="text-lg text-muted">{m.reviewTopAirline()}</p>
              <h2 className="mt-1 text-4xl font-bold">{topAirlineName}</h2>
              <p className="mt-2 text-xl">
                {m.flightsCount({ count: topAirline.count })} ·{" "}
                {m.reviewAirlines({ count: s.airlines })}
              </p>
            </>
          )}
          {topCompanion?.name && (
            <div className="mt-12">
              <p className="text-lg text-muted">{m.reviewTopCompanion()}</p>
              <h2 className="mt-1 text-4xl font-bold">{topCompanion.name}</h2>
              <p className="mt-2 text-xl">{m.flightsCount({ count: topCompanion.count })}</p>
            </div>
          )}
          {s.cabins.length > 0 && (
            <p className="mt-12 text-muted">
              {m.reviewCo2({
                t: fmt1(s.co2Kg / 1000),
              })}
            </p>
          )}
        </>
      ),
    },
    {
      key: "final",
      body: (on) => (
        <>
          <h2 className="text-4xl font-bold">{m.yearReviewTitle({ year })}</h2>
          <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-6">
            {[
              [formatNumber(s.flights), m.statsFlights({ count: s.flights })],
              [dist(s.km), unitShort],
              [formatNumber(hours), m.statsHours({ count: hours })],
              [formatNumber(s.countries), m.statsCountries({ count: s.countries })],
            ].map(([v, l]) => (
              <div key={l}>
                <Num v={v as string} on={on} className="text-4xl font-bold" />
                <p className="text-muted">{l}</p>
              </div>
            ))}
          </div>
          <button
            type="button"
            onClick={makeStory}
            className="mt-10 flex w-full items-center justify-center gap-2 rounded-pill bg-linear-to-r from-accent to-accent2 px-5 py-3.5 font-semibold text-on-accent"
          >
            <Share size={18} /> {m.reviewShare()}
          </button>
          {years.length > 1 && (
            <div className="mt-6 flex flex-wrap justify-center gap-2">
              {years
                .filter((y) => y !== year)
                .slice(0, 6)
                .map((y) => (
                  <button
                    key={y}
                    type="button"
                    onClick={() => onYear(y)}
                    className="rounded-pill border border-line px-3.5 py-2 text-sm"
                  >
                    {m.yearReviewTitle({ year: y })}
                  </button>
                ))}
            </div>
          )}
        </>
      ),
    },
  ];
  const count = cards.length;

  // смена года — к первой карточке
  // biome-ignore lint/correctness/useExhaustiveDependencies: реагируем только на год
  useEffect(() => {
    scroller.current?.scrollTo({ left: 0 });
    setIndex(0);
  }, [year]);

  // автолистание (не на последней карточке, не при удержании, не при «уменьшить движение»)
  const auto = !reduced && !held && !story && index < count - 1;
  // biome-ignore lint/correctness/useExhaustiveDependencies: go стабилен по смыслу
  useEffect(() => {
    if (!auto) return;
    const t = setTimeout(() => go(index + 1), STEP_MS);
    return () => clearTimeout(t);
  }, [auto, index]);

  // клавиатура
  // biome-ignore lint/correctness/useExhaustiveDependencies: go стабилен по смыслу
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (story) return;
      if (e.key === "Escape") onClose();
      if (e.key === "ArrowRight") go(index + 1);
      if (e.key === "ArrowLeft") go(index - 1);
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [index, story, onClose]);

  // ===== картинка =====
  async function makeStory() {
    setStory({ status: "making" });
    try {
      const { renderYearStory } = await import("../lib/yearStory");
      const blob = await renderYearStory({
        mode: theme,
        title: m.yearReviewTitle({ year }),
        hero: { value: formatNumber(s.flights), label: m.statsFlights({ count: s.flights }) },
        tiles: [
          { value: dist(s.km), label: unitShort },
          { value: formatNumber(hours), label: m.statsHours({ count: hours }) },
          { value: formatNumber(s.airports), label: m.statsAirports({ count: s.airports }) },
          { value: formatNumber(s.countries), label: m.statsCountries({ count: s.countries }) },
          { value: formatNumber(s.airlines), label: m.statsAirlines({ count: s.airlines }) },
          { value: `${fmt1(s.km / EARTH_KM)}×`, label: m.reviewEarthLaps() },
        ],
        monthsTitle: m.statsByMonth(),
        months: r.months.map((b) => ({ value: b.flights, label: month(b.key, "narrow") })),
        lines: [
          ...(s.longest
            ? [
                {
                  label: m.statsLongest(),
                  value: `${route(s.longest)} · ${formatDistance(s.longest.km, unit, locale)}`,
                },
              ]
            : []),
          ...(s.topRoute && s.topRoute.count > 1
            ? [
                {
                  label: m.statsTopRoute(),
                  value: `${s.topRoute.a} ⇄ ${s.topRoute.b} · ${m.statsTimes({ count: s.topRoute.count })}`,
                },
              ]
            : []),
          ...(topAirline ? [{ label: m.reviewTopAirline(), value: topAirlineName }] : []),
        ],
        flags: r.countries.map((c) => flagEmoji(c.country)),
      });
      const file = new File([blob], `contrail-${year}.png`, { type: "image/png" });
      setStory({ status: "ready", file, url: URL.createObjectURL(blob) });
    } catch {
      setStory(null);
      toast(m.storyFailed());
    }
  }
  function closeStory() {
    if (story?.status === "ready") URL.revokeObjectURL(story.url);
    setStory(null);
  }
  const canShareFiles =
    story?.status === "ready" && !!navigator.canShare?.({ files: [story.file] });
  async function shareStory() {
    if (story?.status !== "ready") return;
    try {
      await navigator.share({ files: [story.file], title: "Contrail" });
    } catch {
      /* пользователь закрыл меню «Поделиться» */
    }
  }

  return createPortal(
    <div
      className="fixed inset-0 z-50 flex flex-col bg-bg"
      role="dialog"
      aria-modal="true"
      aria-label={m.yearReviewTitle({ year })}
      style={{
        background:
          "radial-gradient(90% 60% at 80% 10%, color-mix(in srgb, var(--accent) 22%, transparent), transparent 70%), radial-gradient(80% 60% at 10% 100%, color-mix(in srgb, var(--accent-2) 18%, transparent), transparent 70%), var(--bg)",
      }}
    >
      {/* полоски прогресса и закрытие */}
      <div
        className="relative z-[1] flex items-center gap-3 px-4"
        style={{ paddingTop: "max(env(safe-area-inset-top), 12px)" }}
      >
        <div className="flex flex-1 gap-1">
          {cards.map((c, i) => (
            <div key={c.key} className="h-1 flex-1 overflow-hidden rounded-full bg-line">
              {i < index || (i === index && !auto) ? (
                <div className="h-full w-full rounded-full bg-fg" />
              ) : i === index ? (
                <div
                  key={`${year}-${index}`}
                  className="review-progress h-full w-full rounded-full bg-fg"
                  style={{
                    animationDuration: `${STEP_MS}ms`,
                    animationPlayState: held ? "paused" : "running",
                  }}
                />
              ) : null}
            </div>
          ))}
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label={m.close()}
          className="grid size-10 place-items-center rounded-full bg-surface2"
        >
          <X size={20} />
        </button>
      </div>

      {/* карточки: свайп (scroll-snap), касание слева — назад, справа — вперёд */}
      {/* biome-ignore lint/a11y/noStaticElementInteractions: клавиатура — стрелки на window */}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: клавиатура — стрелки на window */}
      <div
        ref={scroller}
        className="review-scroller no-scrollbar flex min-h-0 flex-1 overflow-x-auto overflow-y-hidden"
        onScroll={(e) => {
          if (Date.now() < settling.current) return;
          const el = e.currentTarget;
          const i = Math.round(el.scrollLeft / Math.max(1, el.clientWidth));
          if (i !== index) setIndex(i);
        }}
        onPointerDown={() => setHeld(true)}
        onPointerUp={() => setHeld(false)}
        onPointerCancel={() => setHeld(false)}
        onPointerLeave={() => setHeld(false)}
        onClick={(e) => {
          if ((e.target as HTMLElement).closest("button,a")) return;
          const w = e.currentTarget.clientWidth;
          go(e.clientX < w / 3 ? index - 1 : index + 1);
        }}
      >
        {cards.map((c, i) => (
          <section
            key={`${year}-${c.key}`}
            className="review-card flex h-full w-full shrink-0 flex-col justify-center overflow-y-auto px-8 pb-16"
            inert={i !== index}
            aria-label={`${i + 1} / ${count}`}
          >
            <div className="mx-auto w-full max-w-md">{c.body(i === index)}</div>
          </section>
        ))}
      </div>
      <p className="sr-only" aria-live="polite">
        {`${index + 1} / ${count}`}
      </p>

      <Sheet
        open={!!story}
        onClose={closeStory}
        title={m.storyImage()}
        footer={
          story?.status === "ready" && (
            <div className="flex gap-2">
              {canShareFiles && (
                <button
                  type="button"
                  onClick={shareStory}
                  className="flex flex-1 items-center justify-center gap-2 rounded-pill bg-linear-to-r from-accent to-accent2 px-5 py-3 font-semibold text-on-accent"
                >
                  <Share size={18} /> {m.share()}
                </button>
              )}
              <a
                href={story.url}
                download={`contrail-${year}.png`}
                className={`flex flex-1 items-center justify-center gap-2 rounded-pill px-5 py-3 font-semibold ${canShareFiles ? "bg-surface2" : "bg-linear-to-r from-accent to-accent2 text-on-accent"}`}
              >
                <Download size={18} /> {m.download()}
              </a>
            </div>
          )
        }
      >
        {story?.status === "ready" ? (
          <>
            <img
              src={story.url}
              alt={m.yearReviewTitle({ year })}
              className="mx-auto max-h-[58dvh] rounded-2xl shadow-card"
            />
            <p className="mt-3 text-center text-sm text-muted">{m.storyHint()}</p>
          </>
        ) : (
          <p className="py-10 text-center text-muted">{m.storyMaking()}</p>
        )}
      </Sheet>
    </div>,
    document.body,
  );
}
