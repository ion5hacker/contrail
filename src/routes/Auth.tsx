import { Plane } from "lucide-react";
import { type FormEvent, useState } from "react";
import { LanguagePicker } from "../components/LanguagePicker";
import { type ErrKey, signIn, signUp } from "../data/auth";
import { m, useLocale } from "../lib/i18n";

const AUTH_ERR: Record<ErrKey, () => string> = {
  errInvalid: m.errInvalid,
  errExists: m.errExists,
  errWeak: m.errWeak,
  errClosed: m.errClosed,
  errNetwork: m.errNetwork,
  errGeneric: m.errGeneric,
};

export function AuthScreen() {
  useLocale();
  const [mode, setMode] = useState<"in" | "up">("in");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<ErrKey | null>(null);

  async function submit(e: FormEvent) {
    e.preventDefault();
    setBusy(true);
    setErr(null);
    setErr(await (mode === "in" ? signIn : signUp)(email.trim(), password));
    setBusy(false);
  }

  const field =
    "w-full rounded-2xl border border-line bg-surface2 px-4 py-3.5 text-base outline-none focus:border-accent";
  return (
    <main
      className="mx-auto flex h-full max-w-sm flex-col justify-center px-6"
      style={{
        paddingTop: "env(safe-area-inset-top)",
        paddingBottom: "env(safe-area-inset-bottom)",
      }}
    >
      <div className="mb-8 flex flex-col items-center gap-3 text-center">
        <div className="grid size-16 place-items-center rounded-3xl bg-linear-to-br from-accent to-accent2 text-on-accent shadow-card">
          <Plane size={32} />
        </div>
        <h1 className="text-3xl font-bold tracking-tight">Contrail</h1>
        <p className="text-muted">{m.welcome()}</p>
      </div>
      <form onSubmit={submit} className="glass flex flex-col gap-3 rounded-card p-5">
        <input
          className={field}
          type="email"
          inputMode="email"
          autoComplete="username"
          autoCapitalize="none"
          autoCorrect="off"
          required
          placeholder={m.email()}
          aria-label={m.email()}
          value={email}
          onChange={(e) => setEmail(e.target.value)}
        />
        <input
          className={field}
          type="password"
          autoComplete={mode === "in" ? "current-password" : "new-password"}
          minLength={8}
          required
          placeholder={m.password()}
          aria-label={m.password()}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
        />
        {err && (
          <p role="alert" className="text-sm text-red-400">
            {AUTH_ERR[err]()}
          </p>
        )}
        <button
          type="submit"
          disabled={busy}
          className="rounded-2xl bg-linear-to-br from-accent to-accent2 py-3.5 text-base font-semibold text-on-accent transition-transform active:scale-[0.98] disabled:opacity-60"
        >
          {mode === "in" ? m.signIn() : m.signUp()}
        </button>
        <button
          type="button"
          onClick={() => {
            setMode(mode === "in" ? "up" : "in");
            setErr(null);
          }}
          className="py-1 text-sm text-muted"
        >
          {mode === "in" ? m.noAccount() : m.haveAccount()}
        </button>
      </form>
      <LanguagePicker compact className="mt-6" />
    </main>
  );
}
