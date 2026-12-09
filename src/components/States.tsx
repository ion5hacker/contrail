// Общие состояния экранов: скелетон загрузки и карточка ошибки с повтором.
import { CloudOff } from "lucide-react";
import { m } from "../lib/i18n";

/** Скелетон списка карточек; для скринридера — «Загрузка…». */
export function Skeleton({ rows = 3, height = "h-28" }: { rows?: number; height?: string }) {
  return (
    <div aria-busy="true" className="flex flex-col gap-3">
      <span className="sr-only" role="status">
        {m.loading()}
      </span>
      {Array.from({ length: rows }, (_, i) => (
        <div
          // biome-ignore lint/suspicious/noArrayIndexKey: статичные заглушки
          key={i}
          aria-hidden
          className={`skeleton rounded-card ${height}`}
          style={{ animationDelay: `${i * 120}ms` }}
        />
      ))}
    </div>
  );
}

/** Ошибка загрузки (данных из кеша нет): текст + «Повторить». */
export function ErrorCard({ onRetry }: { onRetry: () => void }) {
  return (
    <div
      role="alert"
      className="glass flex flex-col items-center gap-3 rounded-card p-6 text-center"
    >
      <CloudOff size={28} className="text-muted" aria-hidden />
      <p>{m.errNetwork()}</p>
      <button
        type="button"
        onClick={onRetry}
        className="rounded-pill border border-line px-5 py-2.5 text-accent active:scale-95 transition-transform"
      >
        {m.retry()}
      </button>
    </div>
  );
}
