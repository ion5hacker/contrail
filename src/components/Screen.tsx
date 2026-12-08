import type { ReactNode } from "react";

export function Screen({
  title,
  action,
  children,
}: {
  title: string;
  action?: ReactNode;
  children: ReactNode;
}) {
  return (
    <main
      className="mx-auto flex h-full max-w-xl flex-col px-5"
      style={{ paddingTop: "max(env(safe-area-inset-top), 16px)" }}
    >
      <div className="mb-4 flex items-center gap-2">
        <h1 className="min-w-0 flex-1 truncate text-3xl font-bold tracking-tight">{title}</h1>
        {action}
      </div>
      <div className="no-scrollbar -mx-5 flex min-h-0 flex-1 flex-col overflow-y-auto px-5 pb-32">
        {children}
      </div>
    </main>
  );
}

export function Placeholder({ text }: { text: string }) {
  return <p className="glass rounded-card p-6 text-muted">{text}</p>;
}

export const iconBtn =
  "grid size-10 shrink-0 place-items-center rounded-full bg-surface2 text-fg active:scale-95 transition-transform";
