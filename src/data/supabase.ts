// Лёгкий клиент Supabase: postgrest-js сразу, auth-js и Storage — ленивыми чанками.
// createClient из supabase-js всегда тянет Realtime (+phoenix), Storage и Functions —
// ~30 KB gzip в главном чанке, а Realtime приложению не нужен вовсе. auth-js (~25 KB gzip)
// первому экрану тоже не нужен: сессию читаем из localStorage (src/data/auth.ts),
// а сам клиент авторизации грузится параллельно и нужен уже для запросов.
import { PostgrestClient } from "@supabase/postgrest-js";
import type { Database } from "./database.types";

const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;

export const isConfigured = Boolean(url && key);

function create(url: string, key: string) {
  const base = url.replace(/\/+$/, "");
  // Сессия хранится в localStorage (тот же ключ, что у supabase-js) и обновляется
  // автоматически → переживает перезапуск PWA.
  const storageKey = `sb-${new URL(base).hostname.split(".")[0]}-auth-token`;
  let authP: Promise<InstanceType<typeof import("@supabase/auth-js").AuthClient>> | undefined;
  const auth = () => {
    authP ??= import("@supabase/auth-js").then(
      ({ AuthClient }) =>
        new AuthClient({
          url: `${base}/auth/v1`,
          headers: { apikey: key, Authorization: `Bearer ${key}` },
          storageKey,
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: false,
        }),
    );
    return authP;
  };

  /** fetch с ключом проекта и токеном пользователя (как fetchWithAuth в supabase-js). */
  const authFetch =
    (keyAsBearer: boolean): typeof fetch =>
    async (input, init) => {
      const { data } = await (await auth()).getSession();
      const headers = new Headers(init?.headers);
      if (!headers.has("apikey")) headers.set("apikey", key);
      const bearer = data.session?.access_token ?? (keyAsBearer ? key : null);
      if (!headers.has("Authorization") && bearer) headers.set("Authorization", `Bearer ${bearer}`);
      return fetch(input, { ...init, headers });
    };
  const fetchAuth = authFetch(true);

  const rest = new PostgrestClient<Database>(`${base}/rest/v1`, { fetch: fetchAuth });

  let storageP: Promise<import("@supabase/storage-js").StorageClient> | undefined;
  return {
    /** Клиент авторизации (ленивый чанк). */
    auth,
    storageKey,
    /** id вошедшего пользователя из локальной сессии (без сетевого запроса). */
    async userId(): Promise<string | undefined> {
      return (await (await auth()).getSession()).data.session?.user.id;
    },
    from: rest.from.bind(rest),
    rpc: rest.rpc.bind(rest),
    /** Storage — отдельным чанком: нужен только для PDF билетов. */
    storage() {
      storageP ??= import("@supabase/storage-js").then(
        ({ StorageClient }) => new StorageClient(`${base}/storage/v1`, { apikey: key }, fetchAuth),
      );
      return storageP;
    },
    /** Вызов Edge Function: JSON → JSON, без functions-js. */
    async invoke<T>(name: string, body: unknown): Promise<{ status: number; data: T | null }> {
      // новые publishable-ключи не годятся как Bearer для функций — только токен пользователя
      const r = await authFetch(!key.startsWith("sb_"))(`${base}/functions/v1/${name}`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(body),
      });
      return { status: r.status, data: (await r.json().catch(() => null)) as T | null };
    },
  };
}

export type Supabase = ReturnType<typeof create>;
export const supabase: Supabase | null = isConfigured ? create(url as string, key as string) : null;
