import type { ReactNode } from "react";

export function Screen({ title, children }: { title: string; children: ReactNode }) {
  return (
    <main
      className="mx-auto flex h-full max-w-xl flex-col px-5"
      style={{ paddingTop: "max(env(safe-area-inset-top), 16px)", paddingBottom: "7.5rem" }}
    >
      <h1 className="mb-4 text-3xl font-bold tracking-tight">{title}</h1>
      <div className="flex min-h-0 flex-1 flex-col overflow-y-auto">{children}</div>
    </main>
  );
}

export function Placeholder({ text }: { text: string }) {
  return <p className="glass rounded-card p-6 text-muted">{text}</p>;
}
