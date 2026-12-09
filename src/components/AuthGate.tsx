import { type ReactNode, useEffect, useRef } from "react";
import { useSession } from "../data/auth";
import { fetchProfile } from "../data/profile";
import { qc } from "../data/queries";
import { isConfigured } from "../data/supabase";
import { changeLocale, isLocale, m } from "../lib/i18n";
import { AuthScreen } from "../routes/Auth";

export function AuthGate({ children }: { children: ReactNode }) {
  const { loading, session } = useSession();
  const uid = session?.user.id;
  const prevUid = useRef(uid);

  // Язык из профиля — общий для всех устройств: применяем после входа.
  useEffect(() => {
    // другой пользователь или выход — кеш прежнего не показываем
    if (prevUid.current && prevUid.current !== uid) qc.clear();
    prevUid.current = uid;
    if (!uid) return;
    fetchProfile()
      .then((p) => {
        if (p && isLocale(p.locale)) changeLocale(p.locale);
      })
      .catch(() => {}); // офлайн: язык уже есть в localStorage
  }, [uid]);

  if (!isConfigured)
    return (
      <main className="mx-auto flex h-full max-w-sm flex-col justify-center px-6">
        <div className="glass rounded-card p-6">
          <h1 className="mb-2 text-xl font-bold">{m.notConfigured()}</h1>
          <p className="text-muted">{m.notConfiguredHint()}</p>
        </div>
      </main>
    );
  if (loading) return <p className="grid h-full place-items-center text-muted">{m.loading()}</p>;
  return session ? children : <AuthScreen />;
}
