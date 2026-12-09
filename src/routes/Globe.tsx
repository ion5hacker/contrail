// Экран «Глобус»: 3D-сцена (lazy-чанк globe.gl) + фильтры, счётчики, легенда, мини-карточки,
// проигрывание по хронологии и картинка для сторис.
import { Link } from "@tanstack/react-router";
import { Download, Pause, Play, RotateCcw, Share, X } from "lucide-react";
import {
  type ReactNode,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from "react";
import { FilterChip } from "../components/FilterChip";
import { iconBtn } from "../components/Screen";
import { Sheet } from "../components/Sheet";
import type { Flight } from "../data/flights";
import { useAirlines, useAirports, useCompanions, useFlights } from "../data/queries";
import { useProfile, useUnit } from "../data/useProfile";
import { depUtc, flightCode } from "../lib/flights";
import { KM_PER_MI } from "../lib/geo";
import type { GlobeController, Tap } from "../lib/globe/scene";
import {
  buildScene,
  type ColorBy,
  centerOf,
  colorOf,
  cumulativeStats,
  EMPTY_STATS,
  type GlobePoint,
  type GlobeRoute,
  type GlobeStats,
  type GlobeStyle,
  HOME_COLOR,
  makeColoring,
  midpoint,
  nearestPoint,
  nearestRoute,
  type Period,
  type PeriodPreset,
  playStepMs,
  selectFlights,
} from "../lib/globeData";
import { countryName, formatLocalDate, formatNumber, m, useLocale } from "../lib/i18n";
import { airlineLabel, airportLabel } from "../lib/reference";
import { createStore, toast, useStore } from "../lib/store";
import { useResolvedTheme } from "../lib/theme";

// 3D-движок начинает грузиться вместе с чанком экрана (в т.ч. при предзагрузке по касанию таба).
let scene3d: Promise<typeof import("../lib/globe/scene")> | undefined;
const loadScene = () => {
  scene3d ??= import("../lib/globe/scene");
  scene3d.catch(() => {
    scene3d = undefined;
  });
  return scene3d;
};
if (typeof window !== "undefined") loadScene();

// ===== настройки экрана: живут вне компонента и в localStorage =====
type Settings = { period: Period; companion: string; by: ColorBy; style: GlobeStyle };
const KEY = "contrail.globe";
function loadSettings(): Settings {
  const d: Settings = { period: { preset: "all" }, companion: "", by: "year", style: "dots" };
  try {
    const s = JSON.parse(localStorage.getItem(KEY) ?? "{}") as Partial<Settings>;
    return {
      period: s.period?.preset ? s.period : d.period,
      companion: typeof s.companion === "string" ? s.companion : "",
      by: s.by === "airline" ? "airline" : "year",
      style: s.style === "night" ? "night" : "dots",
    };
  } catch {
    return d;
  }
}
const settings = createStore<Settings>(loadSettings());
settings.subscribe(() => localStorage.setItem(KEY, JSON.stringify(settings.get())));
/** Ключ выборки, для которой камера уже наведена (переживает уход с экрана). */
let centeredFor = "";

const mqReduced = () => matchMedia("(prefers-reduced-motion: reduce)");
function useReducedMotion() {
  return useSyncExternalStore(
    (cb) => {
      const q = mqReduced();
      q.addEventListener("change", cb);
      return () => q.removeEventListener("change", cb);
    },
    () => mqReduced().matches,
  );
}

const pad = (n: number) => String(n).padStart(2, "0");
const localToday = () => {
  const d = new Date();
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
};

let webgl: boolean | undefined;
function hasWebGL(): boolean {
  if (webgl === undefined) {
    try {
      const c = document.createElement("canvas");
      webgl = !!(c.getContext("webgl2") || c.getContext("webgl"));
    } catch {
      webgl = false;
    }
  }
  return webgl;
}

export function periodLabel(p: Period, today: string): string {
  const y = Number(today.slice(0, 4));
  if (p.preset === "thisYear") return String(y);
  if (p.preset === "lastYear") return String(y - 1);
  if (p.preset === "custom" && (p.from || p.to)) {
    const f = (d?: string) => (d ? formatLocalDate(d, { dateStyle: "medium" }) : "…");
    return `${f(p.from)} — ${f(p.to)}`;
  }
  return m.periodAll();
}

const NO_FLIGHTS: Flight[] = [];

type Card = { kind: "route"; route: GlobeRoute } | { kind: "point"; point: GlobePoint };
type Story = { status: "making" } | { status: "ready"; file: File; url: string };

export function Globe() {
  const locale = useLocale();
  const unit = useUnit();
  const theme = useResolvedTheme();
  const reduced = useReducedMotion();
  const st = useStore(settings);
  const set = (p: Partial<Settings>) => settings.set({ ...settings.get(), ...p });
  const fq = useFlights();
  const ap = useAirports().data;
  const al = useAirlines().data;
  const companions = useCompanions().data ?? [];
  const profileQ = useProfile();
  const home = profileQ.data?.home_airport;
  const today = localToday();
  const all = fq.data ?? NO_FLIGHTS;
  const companion = companions.some((c) => c.id === st.companion) ? st.companion : "";

  const selected = useMemo(
    () => selectFlights(all, st.period, companion, today),
    [all, st.period, companion, today],
  );
  const coloring = useMemo(() => makeColoring(all, st.by), [all, st.by]);
  const scene = useMemo(
    () => (ap ? buildScene(selected, ap.get, coloring, home, Date.now()) : null),
    [ap, selected, coloring, home],
  );
  const cumulative = useMemo(
    () => (ap && scene ? cumulativeStats(scene.played, ap.get) : []),
    [ap, scene],
  );
  const mode = st.style === "night" ? "dark" : theme;

  // ===== движок =====
  const hostRef = useRef<HTMLDivElement>(null);
  const [ctl, setCtl] = useState<GlobeController | null>(null);
  const [ready, setReady] = useState(false);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    if (!hasWebGL()) {
      setFailed(true);
      return;
    }
    let alive = true;
    let c: GlobeController | undefined;
    loadScene()
      .then((mod) => {
        if (!alive || !hostRef.current) return;
        c = mod.getGlobe();
        c.mount(hostRef.current);
        c.onReady(() => alive && setReady(true));
        setCtl(c);
      })
      .catch(() => alive && setFailed(true));
    return () => {
      alive = false;
      c?.unmount();
    };
  }, []);

  useEffect(() => {
    ctl?.setLook({ style: st.style, mode: theme, reduced });
  }, [ctl, st.style, theme, reduced]);

  // ===== проигрывание =====
  const [play, setPlay] = useState<{ k: number; running: boolean } | null>(null);
  const n = scene?.played.length ?? 0;
  const step = playStepMs(n);
  useEffect(() => {
    if (!play?.running) return;
    const t = setTimeout(
      () => setPlay((p) => (p ? { k: Math.min(n, p.k + 1), running: p.k + 1 < n } : p)),
      play.k === 0 ? 400 : step,
    );
    return () => clearTimeout(t);
  }, [play, n, step]);
  useEffect(() => {
    ctl?.setPlaying(!!play);
  }, [ctl, play]);
  const current = play && play.k > 0 ? scene?.played[play.k - 1] : undefined;
  useEffect(() => {
    if (!ctl || !current || !ap || reduced) return;
    const a = ap.get(current.dep_iata);
    const b = ap.get(current.arr_iata);
    if (!a || !b) return;
    const mid = midpoint({ lat: a.lat, lng: a.lon }, { lat: b.lat, lng: b.lon });
    ctl.flyTo(mid.lat, mid.lon, ctl.fitAltitude(), Math.min(step * 0.9, 1400));
  }, [ctl, current, ap, reduced, step]);

  useEffect(() => {
    if (!ctl || !scene) return;
    ctl.setData({ routes: scene.routes, points: scene.points, by: st.by, play: play?.k });
  }, [ctl, scene, st.by, play?.k]);

  // Камера: наводится на выборку при первом показе и смене периода/попутчика
  // (после загрузки рейсов и профиля — иначе нацелится в пустоту).
  const selKey = `${JSON.stringify(st.period)}|${companion}`;
  const loaded = fq.isSuccess && !profileQ.isPending;
  useEffect(() => {
    if (!ctl || !scene || !loaded || centeredFor === selKey) return;
    const first = centeredFor === "";
    centeredFor = selKey;
    const hp = scene.points.find((p) => p.home);
    const c =
      (first && hp ? { lat: hp.lat, lon: hp.lng } : null) ??
      centerOf(scene.points.map((p) => ({ lat: p.lat, lng: p.lng, w: p.visits || 0.5 }))) ??
      (hp ? { lat: hp.lat, lon: hp.lng } : { lat: 30, lon: 40 });
    ctl.flyTo(Math.max(-50, Math.min(60, c.lat)), c.lon, ctl.fitAltitude(), first ? 0 : 1200);
  }, [ctl, scene, loaded, selKey]);

  // ===== касания =====
  const [card, setCard] = useState<Card | null>(null);
  const sceneRef = useRef(scene);
  sceneRef.current = scene;
  const onTap = useCallback(
    (t: Tap) => {
      const s = sceneRef.current;
      if (!s) return;
      if (t.kind === "route") return setCard({ kind: "route", route: t.route });
      if (t.kind === "point") return setCard({ kind: "point", point: t.point });
      if (t.kind === "globe" && ctl) {
        // палец неточен: ищем аэропорт в ~28 px от касания, затем трассу дуги в ~18 px
        const kpp = ctl.kmPerPx();
        const at = { lat: t.lat, lon: t.lng };
        const p = nearestPoint(at, s.points, 28 * kpp);
        if (p) return setCard({ kind: "point", point: p });
        const r = nearestRoute(at, s.routes, 18 * kpp);
        if (r) return setCard({ kind: "route", route: r });
      }
      setCard(null);
    },
    [ctl],
  );
  useEffect(() => {
    ctl?.onTap(onTap);
  }, [ctl, onTap]);
  // карточка и проигрывание устаревают при смене выборки
  const [cardScene, setCardScene] = useState(scene);
  if (cardScene !== scene) {
    setCardScene(scene);
    setCard(null);
    setPlay(null);
  }

  // ===== подписи =====
  const fmtDist = (km: number) => formatNumber(Math.round(unit === "mi" ? km / KM_PER_MI : km));
  const unitShort = unit === "mi" ? m.miShort() : m.kmShort();
  const tilesOf = (s: GlobeStats) => [
    { value: formatNumber(s.flights), label: m.statFlights() },
    { value: fmtDist(s.km), label: unitShort },
    { value: formatNumber(s.airports), label: m.statAirports() },
    { value: formatNumber(s.countries), label: m.statCountries() },
  ];
  const stats = play ? (cumulative[play.k - 1] ?? EMPTY_STATS) : (scene?.stats ?? EMPTY_STATS);
  const tiles = tilesOf(stats);
  const seriesLabel = (key: string) => {
    if (st.by === "year") return key;
    if (key === "other") return m.legendOther();
    const a = al?.get(key);
    return a ? airlineLabel(a, locale) : key;
  };
  const legend = [
    ...(scene?.legend ?? []).map((l) => ({
      color: colorOf(l.slot, st.by, mode),
      label: seriesLabel(l.key),
    })),
    ...(scene?.points.some((p) => p.home)
      ? [{ color: HOME_COLOR[mode], label: m.legendHome(), dot: true }]
      : []),
    ...(scene?.routes.some((r) => r.upcoming)
      ? [
          {
            color: mode === "dark" ? "#8b97b5" : "#5d6784",
            label: m.legendUpcoming(),
            dashed: true,
          },
        ]
      : []),
  ] as { color: string; label: string; dot?: boolean; dashed?: boolean }[];

  // ===== сторис =====
  const [story, setStory] = useState<Story | null>(null);
  const period = periodLabel(st.period, today);
  async function makeStory() {
    if (!ctl || !scene) return;
    setStory({ status: "making" });
    try {
      const { renderStory } = await import("../lib/globe/story");
      const globe = ctl.snapshot(1080);
      // что на экране, то и в картинке (в т.ч. посреди проигрывания)
      const around = (stats.km / 40075).toFixed(1);
      const blob = await renderStory({
        globe,
        mode,
        period,
        stats: tiles,
        extra:
          stats.km >= 20000
            ? m.aroundEarth({ x: Number(around).toLocaleString(locale) })
            : undefined,
        legend,
      });
      const file = new File([blob], "contrail-globe.png", { type: "image/png" });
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

  // ===== разметка =====
  const presets: { v: PeriodPreset; label: string }[] = [
    { v: "all", label: m.periodAll() },
    { v: "thisYear", label: m.periodThisYear() },
    { v: "lastYear", label: m.periodLastYear() },
    { v: "custom", label: m.periodCustom() },
  ];
  const companionName = companions.find((c) => c.id === companion)?.name;
  const empty = !!scene && scene.routes.length === 0;
  const chip = (active: boolean) => (active ? "" : "glass");
  const actionBtn = `${iconBtn} glass disabled:opacity-40`;

  return (
    <main
      className="globe-screen fixed inset-0 overflow-hidden"
      data-style={st.style}
      data-mode={mode}
    >
      <div
        ref={hostRef}
        className="absolute inset-0"
        role="img"
        aria-label={m.globeCanvas()}
        style={{ touchAction: "none" }}
      />
      {!ready && !failed && (
        <div className="pointer-events-none absolute inset-0 grid place-items-center">
          <div className="globe-skeleton size-[min(88vw,420px)] rounded-full" />
          <p className="absolute mt-[min(100vw,470px)] text-sm text-muted">{m.globeLoading()}</p>
        </div>
      )}

      {/* верх: заголовок, действия, фильтры, счётчики */}
      <div
        className="pointer-events-none absolute inset-x-0 top-0 mx-auto flex max-w-xl flex-col gap-3 px-5"
        style={{ paddingTop: "max(env(safe-area-inset-top), 16px)" }}
      >
        <div className="flex items-center gap-2">
          <h1 className="min-w-0 flex-1 truncate text-3xl font-bold tracking-tight">
            {m.tabGlobe()}
          </h1>
          <div className="pointer-events-auto flex gap-2">
            <button
              type="button"
              className={actionBtn}
              aria-label={m.play()}
              disabled={!n || !ready}
              onClick={() => {
                setCard(null);
                setPlay({ k: 0, running: true });
              }}
            >
              <Play size={18} />
            </button>
            <button
              type="button"
              className={actionBtn}
              aria-label={m.storyImage()}
              disabled={!ready || empty}
              onClick={makeStory}
            >
              <Share size={18} />
            </button>
          </div>
        </div>

        <div className="no-scrollbar pointer-events-auto -mx-5 flex gap-2 overflow-x-auto px-5">
          <FilterChip
            className={chip(st.period.preset !== "all")}
            label={st.period.preset === "all" ? m.period() : period}
            active={st.period.preset !== "all"}
            value={st.period.preset}
            onChange={(v) => {
              const preset = v as PeriodPreset;
              const y = today.slice(0, 4);
              set({
                period:
                  preset === "custom"
                    ? { preset, from: st.period.from ?? `${y}-01-01`, to: st.period.to ?? today }
                    : { preset },
              });
            }}
            options={presets}
          />
          {companions.length > 0 && (
            <FilterChip
              className={chip(!!companion)}
              label={companionName ?? m.allCompanions()}
              active={!!companion}
              value={companion}
              onChange={(v) => set({ companion: v })}
              options={[
                { v: "", label: m.allCompanions() },
                ...companions.map((c) => ({ v: c.id, label: c.name })),
              ]}
            />
          )}
          <FilterChip
            className={chip(false)}
            label={st.by === "year" ? m.colorByYear() : m.colorByAirline()}
            active={false}
            value={st.by}
            onChange={(v) => set({ by: v as ColorBy })}
            options={[
              { v: "year", label: m.colorByYear() },
              { v: "airline", label: m.colorByAirline() },
            ]}
          />
          <FilterChip
            className={chip(false)}
            label={st.style === "dots" ? m.styleDots() : m.styleNight()}
            active={false}
            value={st.style}
            onChange={(v) => set({ style: v as GlobeStyle })}
            options={[
              { v: "dots", label: m.styleDots() },
              { v: "night", label: m.styleNight() },
            ]}
          />
        </div>

        {st.period.preset === "custom" && (
          <div className="glass pointer-events-auto flex items-center gap-2 rounded-card px-3 py-2 text-sm">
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

        {!!scene && !empty && (
          <div className="glass grid grid-cols-4 rounded-card px-2 py-2.5 text-center">
            {tiles.map((t) => (
              <div key={t.label} className="min-w-0">
                <div className="truncate text-lg font-bold leading-tight">{t.value}</div>
                <div className="truncate text-[11px] text-muted">{t.label}</div>
              </div>
            ))}
          </div>
        )}
        {!play && !!scene?.upcoming && (
          <p className="-mt-1 px-1 text-xs text-muted">
            {m.upcomingCount({ count: scene.upcoming })}
          </p>
        )}
      </div>

      {(failed || (fq.isSuccess && empty)) && (
        <div className="pointer-events-none absolute inset-x-0 top-1/2 mx-auto max-w-xs -translate-y-1/2 px-5">
          <p className="glass rounded-card p-4 text-center text-sm">
            {failed ? m.globeUnsupported() : all.length === 0 ? m.globeNoFlights() : m.globeEmpty()}
          </p>
        </div>
      )}

      {/* низ: легенда / карточка / проигрывание — над таб-баром */}
      <div
        className="pointer-events-none absolute inset-x-0 mx-auto max-w-xl px-3"
        style={{ bottom: "calc(max(env(safe-area-inset-bottom), 12px) + 76px)" }}
      >
        {play ? (
          <PlayBar
            play={play}
            n={n}
            current={current}
            onToggle={() =>
              setPlay((p) =>
                p ? (p.k >= n ? { k: 0, running: true } : { ...p, running: !p.running }) : p,
              )
            }
            onSeek={(k) => setPlay({ k, running: false })}
            onClose={() => setPlay(null)}
            route={(f) => routeText(f)}
          />
        ) : card ? (
          <MiniCard card={card} onClose={() => setCard(null)} selected={selected}>
            {card.kind === "route" ? routeHead(card.route) : pointHead(card.point)}
          </MiniCard>
        ) : (
          legend.length > 0 && (
            <ul
              className="glass pointer-events-auto mx-auto flex w-fit max-w-full flex-wrap justify-center gap-x-3 gap-y-1 rounded-2xl px-3 py-1.5 text-xs text-muted"
              aria-label={st.by === "year" ? m.colorByYear() : m.colorByAirline()}
            >
              {legend.map((l) => (
                <li key={l.label} className="flex shrink-0 items-center gap-1.5">
                  <Swatch color={l.color} dot={l.dot} dashed={l.dashed} />
                  {l.label}
                </li>
              ))}
            </ul>
          )
        )}
      </div>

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
                download="contrail-globe.png"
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
              alt={`${m.storyImage()}: ${period}`}
              className="mx-auto max-h-[58dvh] rounded-2xl shadow-card"
            />
            <p className="mt-3 text-center text-sm text-muted">{m.storyHint()}</p>
          </>
        ) : (
          <p className="py-10 text-center text-muted">{m.storyMaking()}</p>
        )}
      </Sheet>
    </main>
  );

  // ===== заголовки карточек (замыкают локальные данные) =====
  function routeText(f: Flight) {
    return `${f.dep_iata} → ${f.arr_iata} · ${flightCode(f)}`;
  }

  function routeHead(route: GlobeRoute) {
    const city = (iata: string) => {
      const a = ap?.get(iata);
      return a ? airportLabel(a, locale).city : iata;
    };
    const both =
      route.flights.some((f) => f.dep_iata === route.a.iata) &&
      route.flights.some((f) => f.dep_iata === route.b.iata);
    const first = route.flights[0];
    const [x, y] = first?.dep_iata === route.b.iata ? [route.b, route.a] : [route.a, route.b];
    return (
      <>
        <div className="flex items-center gap-2">
          <Swatch color={colorOf(route.slot, st.by, mode)} dashed={route.upcoming} />
          <span className="font-mono text-lg font-semibold">
            {x.iata} {both ? "⇄" : "→"} {y.iata}
          </span>
          <span className="truncate text-sm text-muted">{seriesLabel(route.colorKey)}</span>
        </div>
        <p className="truncate text-sm text-muted">
          {city(x.iata)} — {city(y.iata)} · {fmtDist(route.km)} {unitShort} ·{" "}
          {m.flightsCount({ count: route.flights.length })}
        </p>
      </>
    );
  }

  function pointHead(point: GlobePoint) {
    const a = ap?.get(point.iata);
    const l = a ? airportLabel(a, locale) : { name: point.iata, city: "" };
    return (
      <>
        <div className="flex items-center gap-2">
          <span className="font-mono text-lg font-semibold">{point.iata}</span>
          <span className="truncate">{l.city}</span>
          {point.home && (
            <span
              className="rounded-pill px-2 py-0.5 text-[11px] font-semibold"
              style={{ background: HOME_COLOR[mode], color: mode === "dark" ? "#04101f" : "#fff" }}
            >
              {m.legendHome()}
            </span>
          )}
        </div>
        <p className="truncate text-sm text-muted">
          {l.name} · {countryName(point.country, locale)}
          {point.visits > 0 && ` · ${m.flightsCount({ count: point.visits })}`}
        </p>
      </>
    );
  }
}

function Swatch({ color, dot, dashed }: { color: string; dot?: boolean; dashed?: boolean }) {
  if (dot) return <span className="size-2.5 shrink-0 rounded-full" style={{ background: color }} />;
  return (
    <span
      className="h-0 w-4 shrink-0 rounded-full border-t-[3px]"
      style={{ borderColor: color, borderTopStyle: dashed ? "dotted" : "solid" }}
    />
  );
}

function MiniCard({
  card,
  selected,
  onClose,
  children,
}: {
  card: Card;
  selected: Flight[];
  onClose: () => void;
  children: ReactNode;
}) {
  const locale = useLocale();
  const list =
    card.kind === "route"
      ? card.route.flights
      : selected.filter((f) => f.dep_iata === card.point.iata || f.arr_iata === card.point.iata);
  const latest = [...list].sort((a, b) => depUtc(b) - depUtc(a));
  const shown = latest.slice(0, 3);
  return (
    <section className="glass pointer-events-auto rounded-card p-4 shadow-card">
      <div className="flex items-start gap-2">
        <div className="min-w-0 flex-1">{children}</div>
        <button
          type="button"
          onClick={onClose}
          aria-label={m.close()}
          className="-mt-1 -mr-1 p-1 text-muted"
        >
          <X size={18} />
        </button>
      </div>
      {shown.length > 0 && (
        <ul className="mt-2 flex flex-col divide-y divide-line">
          {shown.map((f) => (
            <li key={f.id}>
              <Link
                to="/flights/$id"
                params={{ id: f.id }}
                aria-label={`${m.openFlight()}: ${flightCode(f)}`}
                className="flex items-center gap-3 py-2 text-sm"
              >
                <span className="shrink-0 whitespace-nowrap text-muted">
                  {formatLocalDate(f.dep_local, { dateStyle: "medium" }, locale)}
                </span>
                <span className="font-mono">
                  {f.dep_iata}→{f.arr_iata}
                </span>
                <span className="ml-auto font-mono text-muted">{flightCode(f)}</span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      {latest.length > shown.length && (
        <p className="pt-1 text-xs text-muted">
          {m.moreFlights({ count: latest.length - shown.length })}
        </p>
      )}
    </section>
  );
}

function PlayBar({
  play,
  n,
  current,
  onToggle,
  onSeek,
  onClose,
  route,
}: {
  play: { k: number; running: boolean };
  n: number;
  current: Flight | undefined;
  onToggle: () => void;
  onSeek: (k: number) => void;
  onClose: () => void;
  route: (f: Flight) => string;
}) {
  const locale = useLocale();
  const done = play.k >= n;
  return (
    <section
      className="glass pointer-events-auto rounded-card p-3 shadow-card"
      aria-label={m.timeline()}
    >
      <div className="flex items-center gap-3">
        <button
          type="button"
          onClick={onToggle}
          aria-label={done ? m.replay() : play.running ? m.pause() : m.play()}
          className="grid size-11 shrink-0 place-items-center rounded-full bg-linear-to-br from-accent to-accent2 text-on-accent"
        >
          {done ? <RotateCcw size={20} /> : play.running ? <Pause size={20} /> : <Play size={20} />}
        </button>
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold">
            {current ? formatLocalDate(current.dep_local, { dateStyle: "long" }, locale) : "…"}
          </p>
          <p className="truncate font-mono text-xs text-muted">{current ? route(current) : " "}</p>
        </div>
        <span className="shrink-0 text-xs text-muted tabular-nums">
          {play.k}/{n}
        </span>
        <button type="button" onClick={onClose} aria-label={m.close()} className="p-1 text-muted">
          <X size={18} />
        </button>
      </div>
      <input
        type="range"
        min={0}
        max={n}
        step={1}
        value={play.k}
        onChange={(e) => onSeek(Number(e.target.value))}
        aria-label={m.timeline()}
        className="mt-2 w-full accent-[var(--accent)]"
      />
    </section>
  );
}
