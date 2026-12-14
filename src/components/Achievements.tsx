// Достижения на экране «Статистика»: карточка-сводка (сколько получено, последние значки, «новые»)
// и шторка со всеми — полученные с датой и ссылкой на рейс, остальные с прогрессом.
import { Link } from "@tanstack/react-router";
import { ChevronRight } from "lucide-react";
import { useMemo, useState } from "react";
import { useUnit } from "../data/useProfile";
import { type Achievement, achievements, sortAchievements } from "../lib/achievements";
import { formatDistance } from "../lib/geo";
import { formatLocalDate, formatNumber, m, useLocale } from "../lib/i18n";
import type { Leg } from "../lib/stats";
import { Meter } from "./charts";
import { Sheet } from "./Sheet";

/** Явная таблица вместо доступа по ключу: иначе бандлер тянет все сообщения в главный чанк. */
const TEXT: Record<string, readonly [() => string, () => string]> = {
  firstFlight: [m.achFirstFlight, m.achFirstFlightDesc],
  flights10: [m.achFlights10, m.achFlights10Desc],
  flights50: [m.achFlights50, m.achFlights50Desc],
  flights100: [m.achFlights100, m.achFlights100Desc],
  km10k: [m.achKm10k, m.achKm10kDesc],
  earth: [m.achEarth, m.achEarthDesc],
  km100k: [m.achKm100k, m.achKm100kDesc],
  moon: [m.achMoon, m.achMoonDesc],
  day: [m.achDay, m.achDayDesc],
  hours100: [m.achHours100, m.achHours100Desc],
  countries5: [m.achCountries5, m.achCountries5Desc],
  countries10: [m.achCountries10, m.achCountries10Desc],
  countries25: [m.achCountries25, m.achCountries25Desc],
  countries50: [m.achCountries50, m.achCountries50Desc],
  transcon: [m.achTranscon, m.achTransconDesc],
  continents3: [m.achContinents3, m.achContinents3Desc],
  continents6: [m.achContinents6, m.achContinents6Desc],
  equator: [m.achEquator, m.achEquatorDesc],
  longHaul: [m.achLongHaul, m.achLongHaulDesc],
  ultraLong: [m.achUltraLong, m.achUltraLongDesc],
  airports25: [m.achAirports25, m.achAirports25Desc],
  airlines10: [m.achAirlines10, m.achAirlines10Desc],
  loyal: [m.achLoyal, m.achLoyalDesc],
  business: [m.achBusiness, m.achBusinessDesc],
  firstClass: [m.achFirstClass, m.achFirstClassDesc],
  redeye: [m.achRedeye, m.achRedeyeDesc],
  together: [m.achTogether, m.achTogetherDesc],
  day3: [m.achDay3, m.achDay3Desc],
  year12: [m.achYear12, m.achYear12Desc],
};
const title = (id: string) => TEXT[id]?.[0]() ?? id;
const desc = (id: string) => TEXT[id]?.[1]() ?? "";

// ===== какие уже видели: «новые» — полученные после последнего открытия шторки =====
const SEEN_KEY = "contrail.achievements.seen";
function loadSeen(): Set<string> {
  try {
    const v = JSON.parse(localStorage.getItem(SEEN_KEY) ?? "[]");
    return new Set(Array.isArray(v) ? v.filter((x) => typeof x === "string") : []);
  } catch {
    return new Set();
  }
}

export function Achievements({ legs }: { legs: Leg[] }) {
  const list = useMemo(() => sortAchievements(achievements(legs)), [legs]);
  const got = list.filter((a) => a.unlockedBy);
  const [seen, setSeen] = useState(loadSeen);
  const [open, setOpen] = useState<Set<string> | null>(null);
  const fresh = got.filter((a) => !seen.has(a.id));

  const show = () => {
    // «новые» на время открытой шторки — те, что не видели до открытия
    setOpen(new Set(fresh.map((a) => a.id)));
    const all = new Set([...seen, ...got.map((a) => a.id)]);
    localStorage.setItem(SEEN_KEY, JSON.stringify([...all]));
    setSeen(all);
  };

  return (
    <>
      <button
        type="button"
        onClick={show}
        className="glass mb-4 block w-full rounded-card p-4 text-left transition-transform active:scale-[0.99]"
      >
        <span className="mb-2 flex items-center gap-2">
          <span className="flex-1 text-sm font-medium text-muted">{m.achievements()}</span>
          {fresh.length > 0 && (
            <span className="rounded-pill bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">
              {m.achNewCount({ count: fresh.length })}
            </span>
          )}
          <span className="text-sm font-semibold tabular-nums">
            {m.achProgress({ n: formatNumber(got.length), total: formatNumber(list.length) })}
          </span>
          <ChevronRight size={18} className="shrink-0 text-muted" />
        </span>
        <Meter ratio={got.length / list.length} label={m.achievements()} />
        {got.length > 0 ? (
          <span className="mt-3 flex gap-2 overflow-hidden" aria-hidden="true">
            {got.slice(0, 7).map((a) => (
              <span
                key={a.id}
                className="grid size-10 shrink-0 place-items-center rounded-full bg-surface2 text-xl"
              >
                {a.icon}
              </span>
            ))}
          </span>
        ) : (
          <span className="mt-3 block text-sm text-muted">{m.achNone()}</span>
        )}
      </button>

      <Sheet open={open !== null} onClose={() => setOpen(null)} title={m.achievements()} tall>
        {got.length > 0 && <Section title={m.achGot()} list={got} fresh={open ?? new Set()} />}
        {got.length < list.length && (
          <Section
            title={m.achLocked()}
            list={list.filter((a) => !a.unlockedBy)}
            fresh={new Set()}
          />
        )}
      </Sheet>
    </>
  );
}

function Section({
  title: heading,
  list,
  fresh,
}: {
  title: string;
  list: Achievement[];
  fresh: Set<string>;
}) {
  return (
    <section className="mb-5">
      <h3 className="mb-2 text-sm font-medium text-muted">{heading}</h3>
      <ul className="grid grid-cols-2 gap-3">
        {list.map((a) => (
          <li key={a.id}>
            <Badge a={a} isNew={fresh.has(a.id)} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Badge({ a, isNew }: { a: Achievement; isNew: boolean }) {
  const locale = useLocale();
  const unit = useUnit();
  const leg = a.unlockedBy;
  const body = (
    <>
      <span
        className={`text-4xl leading-none ${leg ? "" : "opacity-40 grayscale"}`}
        aria-hidden="true"
      >
        {a.icon}
      </span>
      <span
        className={`mt-2 font-semibold leading-tight hyphens-auto [overflow-wrap:anywhere] ${leg ? "" : "text-muted"}`}
      >
        {title(a.id)}
      </span>
      <span className="mt-0.5 text-xs text-muted">{desc(a.id)}</span>
      <span className="mt-auto pt-2 text-xs text-muted">
        {leg ? (
          m.achUnlocked({
            date: formatLocalDate(leg.f.dep_local, { dateStyle: "short" }, locale),
          })
        ) : a.kind === "once" ? null : (
          <>
            <Meter ratio={a.value / a.target} label={title(a.id)} />
            <span className="mt-1 block tabular-nums">{progressText(a, unit, locale)}</span>
          </>
        )}
      </span>
      {isNew && (
        <span className="absolute top-3 right-3 rounded-pill bg-accent px-2 py-0.5 text-[11px] font-semibold text-on-accent">
          {m.achNew()}
        </span>
      )}
    </>
  );
  const cls = "glass relative flex h-full flex-col rounded-card p-3.5";
  return leg ? (
    <Link to="/flights/$id" params={{ id: leg.f.id }} className={cls}>
      {body}
    </Link>
  ) : (
    <div className={cls}>{body}</div>
  );
}

function progressText(a: Achievement, unit: "km" | "mi", locale: string): string {
  if (a.kind === "km")
    return `${formatDistance(a.value, unit, locale)} / ${formatDistance(a.target, unit, locale)}`;
  if (a.kind === "hours")
    return `${m.hoursShort({ h: formatNumber(Math.floor(a.value / 60)) })} / ${m.hoursShort({
      h: formatNumber(a.target / 60),
    })}`;
  return `${formatNumber(a.value)} / ${formatNumber(a.target)}`;
}
