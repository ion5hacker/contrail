import { useQueryClient } from "@tanstack/react-query";
import { CloudOff } from "lucide-react";
import { useOnline } from "../data/offline";
import { formatDate, m } from "../lib/i18n";

/** Плашка над таб-баром, пока нет сети: данные — из офлайн-кеша, запись недоступна. */
export function OfflineBanner() {
  const online = useOnline();
  const at = useQueryClient().getQueryState(["flights"])?.dataUpdatedAt;
  if (online) return null;
  const today = at && new Date(at).toDateString() === new Date().toDateString();
  const when = at
    ? formatDate(
        at,
        today
          ? { timeStyle: "short" }
          : { day: "numeric", month: "short", hour: "2-digit", minute: "2-digit" },
      )
    : "";
  return (
    <p
      role="status"
      className="pointer-events-none absolute bottom-full left-1/2 mb-2 flex max-w-[calc(100vw-2rem)] -translate-x-1/2 items-center gap-1.5 whitespace-nowrap rounded-full border border-line bg-bg2 px-3 py-1.5 text-xs shadow-card"
    >
      <CloudOff size={14} className="shrink-0 text-amber-500" aria-hidden />
      <span className="truncate">
        {m.offlineBanner()}
        {when && <span className="text-muted"> · {m.offlineSynced({ time: when })}</span>}
      </span>
    </p>
  );
}
