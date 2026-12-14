// Мини-хранилища UI: тосты и открытая форма перелёта.
import { useSyncExternalStore } from "react";

export type Store<T> = {
  get: () => T;
  set: (next: T) => void;
  subscribe: (f: () => void) => () => void;
};

export function createStore<T>(initial: T): Store<T> {
  let v = initial;
  const subs = new Set<() => void>();
  return {
    get: () => v,
    set(next) {
      v = next;
      for (const f of subs) f();
    },
    subscribe(f) {
      subs.add(f);
      return () => subs.delete(f);
    },
  };
}

export function useStore<T>(s: Store<T>): T {
  return useSyncExternalStore(s.subscribe, s.get, s.get);
}

export type Toast = { id: number; text: string; tone: "error" | "info" };
export const toasts = createStore<Toast[]>([]);
let tid = 0;
export function toast(text: string, tone: Toast["tone"] = "error") {
  const id = ++tid;
  toasts.set([...toasts.get(), { id, text, tone }]);
  setTimeout(() => toasts.set(toasts.get().filter((t) => t.id !== id)), 4000);
}

/** PDF, брошенный на окно с любого экрана: экран импорта заберёт его при открытии. */
export const pendingImport = createStore<File | null>(null);
