import type { ReactNode } from "react";

/** Ширина колонки: на телефоне всегда узкая, на десктопе — по содержимому экрана. */
const WIDTH = {
  normal: "max-w-xl lg:max-w-3xl",
  wide: "max-w-xl lg:max-w-5xl",
  /** панель внутри раскладки «список + карточка» */
  pane: "max-w-xl lg:max-w-none",
} as const;

export function Screen({
  title,
  action,
  children,
  width = "normal",
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
  width?: keyof typeof WIDTH;
}) {
  const col = `mx-auto w-full ${WIDTH[width]} px-5 lg:px-8`;
  return (
    // Прокрутка — на всю ширину окна: полоса прокрутки у края, а не посреди экрана.
    <main
      className="flex h-full flex-col"
      style={{ paddingTop: "max(env(safe-area-inset-top), 16px)" }}
    >
      <div className={`${col} mb-4 flex items-center gap-2 lg:pt-4`}>
        <h1 className="min-w-0 flex-1 truncate text-3xl font-bold tracking-tight">{title}</h1>
        {action}
      </div>
      <div
        // biome-ignore lint/a11y/noNoninteractiveTabindex: область прокрутки доступна с клавиатуры, даже если в ней один текст (axe: scrollable-region-focusable)
        tabIndex={0}
        className="screen-scroll flex min-h-0 flex-1 flex-col overflow-y-auto pb-32 outline-none lg:pb-12"
      >
        <div className={`${col} flex flex-1 flex-col`}>{children}</div>
      </div>
    </main>
  );
}

export function Placeholder({ text }: { text: string }) {
  return <p className="glass rounded-card p-6 text-muted">{text}</p>;
}

export const iconBtn =
  "grid size-10 shrink-0 place-items-center rounded-full bg-surface2 text-fg hover:text-accent active:scale-95 transition-[transform,color]";
