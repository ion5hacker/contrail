// Десктоп (≥ 64rem): боковое меню вместо таб-бара, горячие клавиши,
// PDF можно бросить на окно с любого экрана.
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { BarChart3, FileUp, Globe2, Keyboard, PenLine, Plane, Plus, User } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { cachedFlight, useFlights } from "../data/queries";
import { needsMiles } from "../lib/flights";
import { m } from "../lib/i18n";
import { dialogOpen, isTyping } from "../lib/media";
import { createStore, pendingImport, useStore } from "../lib/store";
import { openFlightForm } from "./forms";
import { OfflineBanner } from "./OfflineBanner";
import { Sheet } from "./Sheet";

/** Порядок карточек в списке журнала — для ↑ ↓ (пишет экран «Перелёты»). */
export const listedFlights = createStore<string[]>([]);
/** Поиск по журналу: открыт ли и что введено — переживает переход в карточку. */
export const flightSearch = createStore<{ open: boolean; q: string }>({ open: false, q: "" });

const shortcutsOpen = createStore(false);

const SECTIONS = ["/flights", "/globe", "/stats", "/profile"] as const;

const item =
  "flex items-center gap-3 rounded-2xl px-3 py-2.5 text-[15px] font-medium transition-colors";
const activeItem = { className: "bg-surface2 text-fg" };
const inactiveItem = { className: "text-muted hover:bg-surface hover:text-fg" };

function NavItem({
  to,
  icon,
  label,
  kbd,
  badge,
}: {
  to: (typeof SECTIONS)[number];
  icon: ReactNode;
  label: string;
  kbd: string;
  badge?: ReactNode;
}) {
  return (
    <Link
      to={to}
      preload={to === "/globe" || to === "/stats" ? "intent" : undefined}
      className={item}
      activeProps={activeItem}
      inactiveProps={inactiveItem}
    >
      {icon}
      <span className="min-w-0 flex-1 truncate">{label}</span>
      {badge}
      <kbd aria-hidden>{kbd}</kbd>
    </Link>
  );
}

export function SideNav() {
  const now = Date.now();
  const todo = (useFlights().data ?? []).filter((f) => needsMiles(f, now)).length;
  return (
    <nav
      aria-label={m.navLabel()}
      className="sidenav fixed inset-y-0 left-0 z-10 flex w-(--nav-w) flex-col gap-1 border-r border-line px-3 py-6 backdrop-blur-xl"
    >
      <div className="mb-6 flex items-center gap-2.5 px-3">
        <img
          src={`${import.meta.env.BASE_URL}icon.svg`}
          alt=""
          className="size-8 rounded-[10px]"
          width={32}
          height={32}
        />
        <span className="trail-text text-xl font-bold tracking-tight">Contrail</span>
      </div>
      <Link
        to="/import"
        className="mb-4 flex items-center gap-2.5 rounded-2xl bg-linear-to-r from-accent to-accent2 px-4 py-3 font-semibold text-on-accent shadow-card transition-[filter] hover:brightness-110"
      >
        <Plus size={20} strokeWidth={2.5} />
        <span className="min-w-0 flex-1 truncate">{m.addTicket()}</span>
        <kbd aria-hidden className="border-current/30 text-current opacity-70">
          I
        </kbd>
      </Link>
      <NavItem
        to="/flights"
        icon={<Plane size={20} />}
        label={m.tabFlights()}
        kbd="1"
        badge={
          todo > 0 && (
            <span
              role="status"
              aria-label={m.unclaimedBanner({ count: todo })}
              className="grid min-w-5 place-items-center rounded-full bg-amber-500 px-1.5 text-[11px] font-bold text-black"
            >
              {todo}
            </span>
          )
        }
      />
      <NavItem to="/globe" icon={<Globe2 size={20} />} label={m.tabGlobe()} kbd="2" />
      <NavItem to="/stats" icon={<BarChart3 size={20} />} label={m.tabStats()} kbd="3" />
      <NavItem to="/profile" icon={<User size={20} />} label={m.tabProfile()} kbd="4" />

      <div className="mt-auto flex flex-col gap-1">
        <OfflineBanner inline />
        <button
          type="button"
          onClick={() => openFlightForm()}
          className={`${item} ${inactiveItem.className}`}
        >
          <PenLine size={20} />
          <span className="min-w-0 flex-1 truncate text-left">{m.addManually()}</span>
          <kbd aria-hidden>N</kbd>
        </button>
        <button
          type="button"
          onClick={() => shortcutsOpen.set(true)}
          className={`${item} ${inactiveItem.className}`}
        >
          <Keyboard size={20} />
          <span className="min-w-0 flex-1 truncate text-left">{m.shortcuts()}</span>
          <kbd aria-hidden>?</kbd>
        </button>
      </div>
    </nav>
  );
}

/** Подсказка по горячим клавишам — окно по «?». */
function ShortcutsDialog() {
  const open = useStore(shortcutsOpen);
  const rows: [string[], string][] = [
    [["N"], m.kbdNewFlight()],
    [["I"], m.kbdImport()],
    [["/"], m.kbdSearch()],
    [["1", "2", "3", "4"], m.kbdSections()],
    [["↑", "↓"], m.kbdPrevNext()],
    [["E"], m.kbdEdit()],
    [["Esc"], m.kbdClose()],
    [["?"], m.kbdHelp()],
  ];
  return (
    <Sheet open={open} onClose={() => shortcutsOpen.set(false)} title={m.shortcuts()}>
      <dl className="flex flex-col divide-y divide-line pb-2">
        {rows.map(([keys, text]) => (
          <div key={text} className="flex items-center gap-4 py-2.5">
            <dt className="flex w-28 shrink-0 gap-1">
              {keys.map((k) => (
                <kbd key={k} className="text-[13px]">
                  {k}
                </kbd>
              ))}
            </dt>
            <dd>{text}</dd>
          </div>
        ))}
      </dl>
    </Sheet>
  );
}

const FLIGHT_PATH = /^\/flights\/([^/]+)$/;

/** Горячие клавиши. По коду клавиши, а не символу — работают и в русской раскладке. */
function useShortcuts() {
  const router = useRouter();
  const nav = useNavigate();
  useEffect(() => {
    const step = (dir: 1 | -1) => {
      const ids = listedFlights.get();
      if (!ids.length) return false;
      const cur = router.state.location.pathname.match(FLIGHT_PATH)?.[1];
      const i = cur ? ids.indexOf(cur) : -1;
      const next = ids[i < 0 ? 0 : Math.min(ids.length - 1, Math.max(0, i + dir))];
      if (!next || next === cur) return true;
      void nav({ to: "/flights/$id", params: { id: next } }).then(() =>
        document
          .querySelector(`.cv-auto[href$="/flights/${next}"]`)
          ?.scrollIntoView({ block: "nearest" }),
      );
      return true;
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || e.repeat) return;
      if (isTyping(e.target) || dialogOpen()) return;
      const path = router.state.location.pathname;
      const onFlights = path === "/flights" || FLIGHT_PATH.test(path);
      let done = true;
      if (e.code === "Slash" && e.shiftKey) shortcutsOpen.set(true);
      else if (e.shiftKey) done = false;
      else if (e.code === "KeyN") openFlightForm();
      else if (e.code === "KeyI") void nav({ to: "/import" });
      else if (e.code === "Slash") {
        flightSearch.set({ ...flightSearch.get(), open: true });
        if (!onFlights) void nav({ to: "/flights" });
        requestAnimationFrame(() => document.getElementById("flight-search")?.focus());
      } else if (/^Digit[1-4]$/.test(e.code))
        void nav({ to: SECTIONS[Number(e.code.slice(5)) - 1] });
      else if (onFlights && (e.code === "ArrowDown" || e.code === "KeyJ")) done = step(1);
      else if (onFlights && (e.code === "ArrowUp" || e.code === "KeyK")) done = step(-1);
      else if (e.code === "KeyE") {
        const id = path.match(FLIGHT_PATH)?.[1];
        const f = id && cachedFlight(id);
        if (f) openFlightForm(f);
        else done = false;
      } else done = false;
      if (done) e.preventDefault();
    };
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [router, nav]);
}

/** PDF на окно с любого экрана → импорт. На самом экране импорта он ловит файл сам. */
function DropAnywhere() {
  const router = useRouter();
  const nav = useNavigate();
  const [over, setOver] = useState(false);
  useEffect(() => {
    let depth = 0;
    const files = (e: DragEvent) => !!e.dataTransfer?.types.includes("Files");
    const here = () => router.state.location.pathname === "/import";
    const enter = (e: DragEvent) => {
      if (!files(e) || here()) return;
      depth++;
      setOver(true);
    };
    const leave = (e: DragEvent) => {
      if (!files(e) || here()) return;
      depth = Math.max(0, depth - 1);
      if (!depth) setOver(false);
    };
    const overFn = (e: DragEvent) => {
      if (files(e) && !here()) e.preventDefault();
    };
    const drop = (e: DragEvent) => {
      depth = 0;
      setOver(false);
      if (e.defaultPrevented || !files(e) || here()) return;
      e.preventDefault();
      const file = e.dataTransfer?.files[0];
      if (!file) return;
      pendingImport.set(file);
      void nav({ to: "/import" });
    };
    addEventListener("dragenter", enter);
    addEventListener("dragleave", leave);
    addEventListener("dragover", overFn);
    addEventListener("drop", drop);
    return () => {
      removeEventListener("dragenter", enter);
      removeEventListener("dragleave", leave);
      removeEventListener("dragover", overFn);
      removeEventListener("drop", drop);
    };
  }, [router, nav]);
  if (!over) return null;
  return (
    <div className="sheet-backdrop pointer-events-none fixed inset-0 z-[70] grid place-items-center bg-bg/70 p-10 backdrop-blur-sm">
      <div className="flex flex-col items-center gap-4 rounded-[32px] border-2 border-dashed border-accent px-16 py-14 text-center">
        <span className="grid size-16 place-items-center rounded-full bg-linear-to-br from-accent to-accent2 text-on-accent">
          <FileUp size={30} />
        </span>
        <p className="text-xl font-semibold">{m.dropAnywhere()}</p>
      </div>
    </div>
  );
}

export function DesktopExtras() {
  useShortcuts();
  return (
    <>
      <ShortcutsDialog />
      <DropAnywhere />
    </>
  );
}
