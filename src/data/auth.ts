import type { Session } from "@supabase/supabase-js";
import { useEffect, useState } from "react";
import { supabase } from "./supabase";

export type ErrKey =
  | "errInvalid"
  | "errExists"
  | "errWeak"
  | "errClosed"
  | "errNetwork"
  | "errGeneric";

export type AuthState = { loading: boolean; session: Session | null };

/**
 * Сессия из хранилища как есть — для офлайна. Если токен истёк, а обновить его нельзя
 * (нет сети), supabase отвечает «сессии нет», хотя refresh-токен цел и лежит в хранилище.
 * Тогда показываем журнал из офлайн-кеша; при выходе и отозванном токене supabase сам
 * чистит хранилище — и здесь будет null.
 */
export function storedSession(): Session | null {
  if (!supabase) return null;
  const key = (supabase.auth as unknown as { storageKey?: string }).storageKey;
  try {
    const raw = key ? localStorage.getItem(key) : null;
    const s = raw ? (JSON.parse(raw) as Session) : null;
    return s?.user?.id && s.refresh_token ? s : null;
  } catch {
    return null;
  }
}

export function useSession(): AuthState {
  const [state, setState] = useState<AuthState>({ loading: true, session: null });
  useEffect(() => {
    if (!supabase) return setState({ loading: false, session: null });
    let alive = true;
    supabase.auth.getSession().then(({ data }) => {
      if (alive) setState({ loading: false, session: data.session ?? storedSession() });
    });
    const { data } = supabase.auth.onAuthStateChange((_e, session) =>
      setState({ loading: false, session: session ?? storedSession() }),
    );
    return () => {
      alive = false;
      data.subscription.unsubscribe();
    };
  }, []);
  return state;
}

export function errorKey(e: { message?: string; status?: number; code?: string } | null): ErrKey {
  const m = (e?.message ?? "").toLowerCase();
  const c = e?.code ?? "";
  if (c === "invalid_credentials" || m.includes("invalid login")) return "errInvalid";
  if (c === "user_already_exists" || m.includes("already registered")) return "errExists";
  if (c === "weak_password" || m.includes("password should")) return "errWeak";
  if (c === "signup_disabled" || m.includes("signups not allowed")) return "errClosed";
  if (m.includes("fetch") || m.includes("network")) return "errNetwork";
  return "errGeneric";
}

export async function signIn(email: string, password: string): Promise<ErrKey | null> {
  if (!supabase) return "errGeneric";
  const { error } = await supabase.auth.signInWithPassword({ email, password });
  return error ? errorKey(error) : null;
}

export async function signUp(email: string, password: string): Promise<ErrKey | null> {
  if (!supabase) return "errGeneric";
  const { data, error } = await supabase.auth.signUp({ email, password });
  if (error) return errorKey(error);
  // без подтверждения почты сессия приходит сразу; иначе — войдём вручную
  return data.session ? null : signIn(email, password);
}

export async function signOut() {
  await supabase?.auth.signOut();
}
