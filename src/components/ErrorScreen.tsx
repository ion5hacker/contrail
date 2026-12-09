// Экран сбоя для роутера. После деплоя старая вкладка может не найти удалённый
// lazy-чанк — тогда один раз перезагружаемся сами (новый Service Worker отдаст свежие файлы).
import { useEffect } from "react";
import { m } from "../lib/i18n";

const CHUNK =
  /dynamically imported module|Importing a module script failed|error loading dynamically/i;
const KEY = "contrail:chunk-reload";

export function ErrorScreen({ error }: { error: unknown }) {
  const chunk = CHUNK.test(String((error as Error)?.message ?? error));
  useEffect(() => {
    if (chunk && !sessionStorage.getItem(KEY)) {
      sessionStorage.setItem(KEY, "1");
      location.reload();
    }
  }, [chunk]);
  return (
    <main
      role="alert"
      className="mx-auto flex h-full max-w-sm flex-col items-center justify-center gap-3 px-6 text-center"
    >
      <h1 className="text-xl font-bold">{m.crashTitle()}</h1>
      <p className="text-muted">{m.crashHint()}</p>
      <button
        type="button"
        onClick={() => location.reload()}
        className="mt-2 rounded-pill bg-linear-to-r from-accent to-accent2 px-6 py-3 font-semibold text-on-accent active:scale-95 transition-transform"
      >
        {m.reload()}
      </button>
    </main>
  );
}
