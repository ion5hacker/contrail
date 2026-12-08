import { Monitor, Moon, Sun } from "lucide-react";
import { Screen } from "../components/Screen";
import { setPref, type ThemePref, useThemePref } from "../lib/theme";

const options: { v: ThemePref; label: string; Icon: typeof Sun }[] = [
  { v: "system", label: "Системная", Icon: Monitor },
  { v: "dark", label: "Тёмная", Icon: Moon },
  { v: "light", label: "Светлая", Icon: Sun },
];

export function Profile() {
  const pref = useThemePref();
  return (
    <Screen title="Профиль">
      <section className="glass rounded-card p-4">
        <h2 className="mb-3 text-sm font-medium text-muted">Тема оформления</h2>
        <div className="grid grid-cols-3 gap-2">
          {options.map(({ v, label, Icon }) => (
            <button
              key={v}
              type="button"
              aria-pressed={pref === v}
              onClick={() => setPref(v)}
              className={`flex flex-col items-center gap-1.5 rounded-2xl border py-3 text-sm transition-colors ${
                pref === v ? "border-accent bg-surface2 text-accent" : "border-line text-muted"
              }`}
            >
              <Icon size={20} />
              {label}
            </button>
          ))}
        </div>
      </section>
    </Screen>
  );
}
