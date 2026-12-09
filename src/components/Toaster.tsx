import { toasts, useStore } from "../lib/store";

export function Toaster() {
  const list = useStore(toasts);
  return (
    <div
      aria-live="polite"
      className="pointer-events-none fixed inset-x-0 z-[60] flex flex-col items-center gap-2 px-4"
      style={{ top: "max(env(safe-area-inset-top), 12px)" }}
    >
      {list.map((t) => (
        <p
          key={t.id}
          className={`sheet-backdrop rounded-2xl border border-line bg-bg2 px-4 py-3 text-sm shadow-card ${
            t.tone === "error" ? "text-red-400" : ""
          }`}
        >
          {t.text}
        </p>
      ))}
    </div>
  );
}
