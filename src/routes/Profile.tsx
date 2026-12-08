import { Link } from "@tanstack/react-router";
import { ChevronRight, Info, Monitor, Moon, Sun } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { AirportPicker } from "../components/AirportPicker";
import { LanguagePicker } from "../components/LanguagePicker";
import { Screen } from "../components/Screen";
import { signOut, useSession } from "../data/auth";
import { fetchProfile, updateProfile } from "../data/profile";
import type { DistanceUnit } from "../lib/geo";
import { m, useLocale } from "../lib/i18n";
import { type Airport, airportLabel, loadAirports } from "../lib/reference";
import { setPref, type ThemePref, useThemePref } from "../lib/theme";

const themes: { v: ThemePref; label: () => string; Icon: typeof Sun }[] = [
  { v: "system", label: m.themeSystem, Icon: Monitor },
  { v: "dark", label: m.themeDark, Icon: Moon },
  { v: "light", label: m.themeLight, Icon: Sun },
];

const seg = (on: boolean) =>
  `rounded-2xl border py-3 text-sm transition-colors ${
    on ? "border-accent bg-surface2 text-accent" : "border-line text-muted"
  }`;

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="glass mb-4 rounded-card p-4">
      <h2 className="mb-3 text-sm font-medium text-muted">{title}</h2>
      {children}
    </section>
  );
}

export function Profile() {
  const pref = useThemePref();
  const locale = useLocale();
  const { session } = useSession();
  const [unit, setUnit] = useState<DistanceUnit>("km");
  const [home, setHome] = useState<string | null>(null);
  const [homeAirport, setHomeAirport] = useState<Airport | null>(null);
  const [picking, setPicking] = useState(false);

  useEffect(() => {
    fetchProfile().then((p) => {
      if (!p) return;
      setUnit(p.distance_unit === "mi" ? "mi" : "km");
      setHome(p.home_airport);
    });
  }, []);

  useEffect(() => {
    if (!home) return setHomeAirport(null);
    loadAirports().then(
      (idx) => setHomeAirport(idx.get(home) ?? null),
      () => {},
    );
  }, [home]);

  const saveHome = (code: string | null) => {
    setHome(code);
    setPicking(false);
    void updateProfile({ home_airport: code });
  };
  const homeText = homeAirport
    ? `${homeAirport.iata} · ${airportLabel(homeAirport, locale).city}`
    : (home ?? m.notSet());

  return (
    <Screen title={m.tabProfile()}>
      <Section title={m.language()}>
        <LanguagePicker />
      </Section>

      <Section title={m.theme()}>
        <div className="grid grid-cols-3 gap-2">
          {themes.map(({ v, label, Icon }) => (
            <button
              key={v}
              type="button"
              aria-pressed={pref === v}
              onClick={() => setPref(v)}
              className={`flex flex-col items-center gap-1.5 ${seg(pref === v)}`}
            >
              <Icon size={20} />
              {label()}
            </button>
          ))}
        </div>
      </Section>

      <Section title={m.homeAirport()}>
        {picking ? (
          <AirportPicker onPick={(a) => saveHome(a.iata)} onCancel={() => setPicking(false)} />
        ) : (
          <div className="flex items-center gap-2">
            <p className="min-w-0 flex-1 truncate text-lg">{homeText}</p>
            {home && (
              <button
                type="button"
                onClick={() => saveHome(null)}
                className="px-2 text-sm text-muted"
              >
                {m.clear()}
              </button>
            )}
            <button
              type="button"
              onClick={() => setPicking(true)}
              className="rounded-pill border border-line px-4 py-2 text-sm"
            >
              {m.change()}
            </button>
          </div>
        )}
      </Section>

      <Section title={m.distanceUnit()}>
        <div className="grid grid-cols-2 gap-2">
          {(["km", "mi"] as const).map((u) => (
            <button
              key={u}
              type="button"
              aria-pressed={unit === u}
              onClick={() => {
                setUnit(u);
                void updateProfile({ distance_unit: u });
              }}
              className={seg(unit === u)}
            >
              {u === "km" ? m.unitKm() : m.unitMi()}
            </button>
          ))}
        </div>
      </Section>

      <Link to="/about" className="glass mb-4 flex items-center gap-3 rounded-card p-4">
        <Info size={20} className="text-accent" />
        <span className="flex-1">{m.about()}</span>
        <ChevronRight size={20} className="text-muted" />
      </Link>

      <Section title={m.account()}>
        <p className="mb-3 truncate">{session?.user.email}</p>
        <button
          type="button"
          onClick={() => signOut()}
          className="w-full rounded-2xl border border-line py-3 text-base active:scale-[0.98] transition-transform"
        >
          {m.signOut()}
        </button>
      </Section>
    </Screen>
  );
}
