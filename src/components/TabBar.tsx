import { Link } from "@tanstack/react-router";
import { BarChart3, Globe2, Plane, Plus, User } from "lucide-react";
import { m } from "../lib/i18n";

const tab = "flex flex-1 flex-col items-center gap-1 py-2 text-[11px] text-muted transition-colors";
const active = { className: "text-accent" };

export function TabBar() {
  return (
    <nav
      aria-label={m.navLabel()}
      className="glass fixed inset-x-3 z-10 flex items-center rounded-[28px] px-2 shadow-card"
      style={{ bottom: "max(env(safe-area-inset-bottom), 12px)" }}
    >
      <Link to="/flights" className={tab} activeProps={active}>
        <Plane size={22} /> {m.tabFlights()}
      </Link>
      <Link to="/globe" className={tab} activeProps={active}>
        <Globe2 size={22} /> {m.tabGlobe()}
      </Link>
      <Link
        to="/import"
        aria-label={m.addTicket()}
        className="-mt-7 mx-1 grid size-14 shrink-0 place-items-center rounded-full bg-linear-to-br from-accent to-accent2 text-on-accent shadow-card active:scale-95 transition-transform"
      >
        <Plus size={28} strokeWidth={2.5} />
      </Link>
      <Link to="/stats" className={tab} activeProps={active}>
        <BarChart3 size={22} /> {m.tabStats()}
      </Link>
      <Link to="/profile" className={tab} activeProps={active}>
        <User size={22} /> {m.tabProfile()}
      </Link>
    </nav>
  );
}
