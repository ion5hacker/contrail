// Офлайн: кеш запросов в IndexedDB (журнал читается в авиарежиме) и запрет записи без сети.
import { onlineManager } from "@tanstack/react-query";
import type { PersistedClient, Persister } from "@tanstack/react-query-persist-client";
import { useSyncExternalStore } from "react";

/** Запись без сети запрещена: понятное сообщение вместо зависшего запроса. */
export class OfflineError extends Error {
  constructor() {
    super("offline");
  }
}

// TanStack стартует с «сеть есть» и ждёт события offline. Если приложение открыли
// уже в авиарежиме, события не будет — берём начальное состояние у браузера.
if (typeof navigator !== "undefined" && "onLine" in navigator)
  onlineManager.setOnline(navigator.onLine);

export const isOnline = () => onlineManager.isOnline();

export function assertOnline() {
  if (!onlineManager.isOnline()) throw new OfflineError();
}

export function useOnline(): boolean {
  return useSyncExternalStore(
    (f) => onlineManager.subscribe(f),
    () => onlineManager.isOnline(),
    () => true,
  );
}

// ===== IndexedDB =====
const DB = "contrail";
const STORE = "kv";
const KEY = "query-cache";

let dbp: Promise<IDBDatabase> | null = null;
function open(): Promise<IDBDatabase> {
  dbp ??= new Promise((resolve, reject) => {
    const r = indexedDB.open(DB, 1);
    r.onupgradeneeded = () => r.result.createObjectStore(STORE);
    r.onsuccess = () => resolve(r.result);
    r.onerror = () => reject(r.error);
  });
  return dbp;
}

async function tx<T>(mode: IDBTransactionMode, fn: (s: IDBObjectStore) => IDBRequest<T>) {
  const db = await open();
  return new Promise<T>((resolve, reject) => {
    const req = fn(db.transaction(STORE, mode).objectStore(STORE));
    req.onsuccess = () => resolve(req.result);
    req.onerror = () => reject(req.error);
  });
}

/** Persister TanStack Query поверх IndexedDB (structured clone, без JSON). */
export const idbPersister: Persister = {
  persistClient: (c) => tx("readwrite", (s) => s.put(c, KEY)).then(() => undefined),
  restoreClient: () =>
    tx<PersistedClient | undefined>("readonly", (s) => s.get(KEY)).catch(() => undefined),
  removeClient: () => tx("readwrite", (s) => s.delete(KEY)).then(() => undefined),
};

/** Версия формата кеша: сменить при несовместимом изменении данных. */
export const CACHE_BUSTER = "1";
export const CACHE_MAX_AGE = 1000 * 60 * 60 * 24 * 60; // 60 дней

/** Сохраняются только данные пользователя (справочники лежат в кеше Service Worker). */
export const persistable = (key: readonly unknown[]) =>
  ["flights", "companions", "loyalty", "profile"].includes(String(key[0]));
