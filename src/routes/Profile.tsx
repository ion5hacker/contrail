import { Link } from "@tanstack/react-router";
import { ChevronRight, Info, Monitor, Moon, Sun, Users } from "lucide-react";
import { type ReactNode, useState } from "react";
import { AirportPicker } from "../components/AirportPicker";
import { DataSection } from "../components/DataSection";
import { LanguagePicker } from "../components/LanguagePicker";
import { LoyaltyPrograms } from "../components/LoyaltyPrograms";
import { Screen } from "../components/Screen";
import { signOut, useSession } from "../data/auth";
import { isOnline } from "../data/offline";
import { type ProfilePatch, updateProfile } from "../data/profile";
import { qc, useAirports } from "../data/queries";
import { useProfile } from "../data/useProfile";
import type { DistanceUnit } from "../lib/geo";
import { m, useLocale } from "../lib/i18n";
import { airportLabel } from "../lib/reference";
import { toast } from "../lib/store";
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
  const profile = useProfile().data;
  const airports = useAirports().data;
  const [picking, setPicking] = useState(false);
  const unit: DistanceUnit = profile?.distance_unit === "mi" ? "mi" : "km";
  const home = profile?.home_airport ?? null;
  const ai = profile?.ai_parsing_enabled !== false;
  const homeAirport = home ? airports?.get(home) : undefined;

  const patch = (p: ProfilePatch) => {
    if (!isOnline()) return toast(m.errOffline());
    qc.setQueryData(["profile"], (old: typeof profile) => (old ? { ...old, ...p } : old));
    void updateProfile(p).then(() => qc.invalidateQueries({ queryKey: ["profile"] }));
  };
  const saveHome = (code: string | null) => {
    setPicking(false);
    patch({ home_airport: code });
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
              onClick={() => patch({ distance_unit: u })}
              className={seg(unit === u)}
            >
              {u === "km" ? m.unitKm() : m.unitMi()}
            </button>
          ))}
        </div>
      </Section>

      <Section title={m.passportName()}>
        <input
          key={profile?.passport_name_latin ?? ""}
          defaultValue={profile?.passport_name_latin ?? ""}
          placeholder="IVANOV IVAN"
          autoCapitalize="characters"
          autoComplete="off"
          aria-label={m.passportName()}
          onBlur={(e) => {
            const v = e.target.value
              .toUpperCase()
              .replace(/[^A-Z' -]/g, "")
              .replace(/\s+/g, " ")
              .trim();
            if (v !== (profile?.passport_name_latin ?? ""))
              patch({ passport_name_latin: v || null });
          }}
          className="w-full rounded-2xl border border-line bg-surface2 px-3.5 py-3 font-mono text-base uppercase outline-none focus:border-accent"
        />
        <p className="mt-2 text-xs text-muted">{m.passportNameHint()}</p>
      </Section>

      <Section title={m.aiParsing()}>
        <div className="grid grid-cols-2 gap-2">
          {[true, false].map((on) => (
            <button
              key={String(on)}
              type="button"
              aria-pressed={ai === on}
              onClick={() => patch({ ai_parsing_enabled: on })}
              className={seg(ai === on)}
            >
              {on ? m.on() : m.off()}
            </button>
          ))}
        </div>
        <p className="mt-3 text-xs leading-relaxed text-muted">{m.aiParsingHint()}</p>
      </Section>

      <LoyaltyPrograms />

      <Link to="/companions" className="glass mb-4 flex items-center gap-3 rounded-card p-4">
        <Users size={20} className="text-accent" />
        <span className="flex-1">{m.companions()}</span>
        <ChevronRight size={20} className="text-muted" />
      </Link>

      <DataSection />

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
