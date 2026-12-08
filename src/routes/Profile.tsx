import { Monitor, Moon, Sun } from "lucide-react";
import { Screen } from "../components/Screen";
import { signOut, useSession } from "../data/auth";
import { t } from "../lib/strings";
import { setPref, type ThemePref, useThemePref } from "../lib/theme";

const options: { v: ThemePref; label: string; Icon: typeof Sun }[] = [
  { v: "system", label: "Системная", Icon: Monitor },
  { v: "dark", label: "Тёмная", Icon: Moon },
  { v: "light", label: "Светлая", Icon: Sun },
];

export function Profile() {
  const pref = useThemePref();
  const { session } = useSession();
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
      <section className="glass mt-4 rounded-card p-4">
        <h2 className="mb-1 text-sm font-medium text-muted">{t("account")}</h2>
        <p className="mb-3 truncate">{session?.user.email}</p>
        <button
          type="button"
          onClick={() => signOut()}
          className="w-full rounded-2xl border border-line py-3 text-base active:scale-[0.98] transition-transform"
        >
          {t("signOut")}
        </button>
      </section>
    </Screen>
  );
}
