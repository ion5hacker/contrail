import { Link } from "@tanstack/react-router";
import { BarChart3, Globe2, Plane, Plus, User } from "lucide-react";
import { useFlights } from "../data/queries";
import { needsMiles } from "../lib/flights";
import { m } from "../lib/i18n";
import { OfflineBanner } from "./OfflineBanner";

const tab = "flex flex-1 flex-col items-center gap-1 py-2 text-[11px] text-muted transition-colors";
const active = { className: "text-accent" };

export function TabBar() {
  const now = Date.now();
  const todo = (useFlights().data ?? []).filter((f) => needsMiles(f, now)).length;
  return (
    <nav
      aria-label={m.navLabel()}
      className="glass tabbar fixed inset-x-3 z-10 flex items-center rounded-[28px] px-2 shadow-card"
      style={{ bottom: "max(env(safe-area-inset-bottom), 12px)" }}
    >
      <OfflineBanner />
      <Link to="/flights" className={tab} activeProps={active}>
        <span className="relative">
          <Plane size={22} />
          {todo > 0 && (
            <span
              role="status"
              aria-label={m.unclaimedBanner({ count: todo })}
              className="absolute -top-1.5 -right-2.5 grid min-w-4 place-items-center rounded-full bg-amber-500 px-1 text-[10px] font-bold text-black"
            >
              {todo}
            </span>
          )}
        </span>
        {m.tabFlights()}
      </Link>
      <Link to="/globe" preload="intent" className={tab} activeProps={active}>
        <Globe2 size={22} /> {m.tabGlobe()}
      </Link>
      <Link
        to="/import"
        aria-label={m.addTicket()}
        className="-mt-7 mx-1 grid size-14 shrink-0 place-items-center rounded-full bg-linear-to-br from-accent to-accent2 text-on-accent shadow-card active:scale-95 transition-transform"
      >
        <Plus size={28} strokeWidth={2.5} />
      </Link>
      <Link to="/stats" preload="intent" className={tab} activeProps={active}>
        <BarChart3 size={22} /> {m.tabStats()}
      </Link>
      <Link to="/profile" className={tab} activeProps={active}>
        <User size={22} /> {m.tabProfile()}
      </Link>
    </nav>
  );
}
