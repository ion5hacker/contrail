import { X } from "lucide-react";
import { type ReactNode, useEffect } from "react";
import { createPortal } from "react-dom";
import { m } from "../lib/i18n";

/** Нижняя шторка поверх экрана (форма, редактирование); на десктопе — окно по центру. */
export function Sheet({
  open,
  onClose,
  title,
  children,
  footer,
  tall,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  children: ReactNode;
  footer?: ReactNode;
  /** На всю высоту — поле поиска наверху, над клавиатурой. */
  tall?: boolean;
}) {
  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && onClose();
    addEventListener("keydown", onKey);
    return () => removeEventListener("keydown", onKey);
  }, [open, onClose]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex flex-col justify-end lg:items-center lg:justify-center lg:p-8">
      <button
        type="button"
        aria-label={m.close()}
        onClick={onClose}
        className="sheet-backdrop absolute inset-0 bg-black/50"
      />
      <section
        role="dialog"
        aria-modal="true"
        aria-label={title}
        className={`sheet-panel relative mx-auto flex max-h-[92dvh] ${tall ? "h-[92dvh] lg:h-[min(760px,85dvh)]" : ""} w-full max-w-xl flex-col rounded-t-[28px] border border-line bg-bg2 shadow-card lg:max-h-[85dvh] lg:rounded-[28px]`}
      >
        <header className="flex items-center gap-2 px-5 pt-3 pb-2">
          <div className="absolute top-2 left-1/2 h-1 w-10 -translate-x-1/2 rounded-full bg-line lg:hidden" />
          <h2 className="flex-1 pt-2 text-lg font-semibold">{title}</h2>
          <button
            type="button"
            onClick={onClose}
            aria-label={m.close()}
            className="mt-2 grid size-9 place-items-center rounded-full bg-surface2 text-muted hover:text-fg"
          >
            <X size={18} />
          </button>
        </header>
        <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-5 pb-4">
          {children}
        </div>
        {footer && (
          <footer className="sheet-footer border-t border-line px-5 pt-3">{footer}</footer>
        )}
      </section>
    </div>,
    document.body,
  );
}
