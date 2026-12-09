// Общее для форм: тексты ошибок, кнопки-сегменты, глобальная шторка перелёта.
// Сама форма (FlightForm.tsx: пикеры, проверка) — ленивым чанком: нужна только по кнопке.
import { useRouterState } from "@tanstack/react-router";
import { lazy, Suspense, useEffect } from "react";
import { DbError } from "../data/db";
import type { Flight } from "../data/flights";
import { OfflineError } from "../data/offline";
import type { FormErr } from "../lib/flightForm";
import { m } from "../lib/i18n";
import { createStore, useStore } from "../lib/store";

const FlightForm = lazy(() => import("./FlightForm").then((x) => ({ default: x.FlightForm })));

/** Явная таблица вместо доступа по ключу: иначе бандлер тянет все сообщения в главный чанк. */
const FORM_ERR: Record<FormErr, () => string> = {
  errRequired: m.errRequired,
  errAirport: m.errAirport,
  errSameAirport: m.errSameAirport,
  errAirline: m.errAirline,
  errFlightNo: m.errFlightNo,
  errArrBeforeDep: m.errArrBeforeDep,
  errNumber: m.errNumber,
};
export const formErrText = (e: FormErr) => FORM_ERR[e]();

/** Глобально: какая форма открыта (null — закрыта, "new" — новый перелёт). */
export const flightForm = createStore<Flight | "new" | null>(null);
export const openFlightForm = (f?: Flight) => flightForm.set(f ?? "new");

export const saveErrorText = (e: unknown) =>
  e instanceof OfflineError
    ? m.errOffline()
    : e instanceof DbError && e.code === "23505"
      ? m.errDuplicate()
      : m.errSave();

export function Segmented<T extends string>({
  value,
  options,
  label,
  onChange,
  cols = options.length,
}: {
  value: T;
  options: readonly T[];
  label: (v: T) => string;
  onChange: (v: T) => void;
  cols?: number;
}) {
  return (
    <div
      className="grid gap-1.5"
      style={{ gridTemplateColumns: `repeat(${cols}, minmax(0, 1fr))` }}
    >
      {options.map((o) => (
        <button
          key={o}
          type="button"
          aria-pressed={value === o}
          onClick={() => onChange(o)}
          className={`truncate rounded-xl border px-1 py-2.5 text-sm transition-colors ${
            value === o ? "border-accent bg-surface2 text-accent" : "border-line text-muted"
          }`}
        >
          {label(o)}
        </button>
      ))}
    </div>
  );
}

export function FlightFormHost() {
  const cur = useStore(flightForm);
  const path = useRouterState({ select: (st) => st.location.pathname });
  // Переход на другой экран закрывает форму.
  // biome-ignore lint/correctness/useExhaustiveDependencies: реагируем только на смену пути
  useEffect(() => flightForm.set(null), [path]);
  if (!cur) return null;
  return (
    <Suspense>
      <FlightForm
        key={cur === "new" ? "new" : cur.id}
        flight={cur === "new" ? undefined : cur}
        onClose={() => flightForm.set(null)}
      />
    </Suspense>
  );
}
