import type { ReactNode } from "react";
import { useSession } from "../data/auth";
import { isConfigured } from "../data/supabase";
import { t } from "../lib/strings";
import { AuthScreen } from "../routes/Auth";

export function AuthGate({ children }: { children: ReactNode }) {
  const { loading, session } = useSession();
  if (!isConfigured)
    return (
      <main className="mx-auto flex h-full max-w-sm flex-col justify-center px-6">
        <div className="glass rounded-card p-6">
          <h1 className="mb-2 text-xl font-bold">{t("notConfigured")}</h1>
          <p className="text-muted">{t("notConfiguredHint")}</p>
        </div>
      </main>
    );
  if (loading) return <p className="grid h-full place-items-center text-muted">{t("loading")}</p>;
  return session ? <>{children}</> : <AuthScreen />;
}
