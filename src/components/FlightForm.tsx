import { useRouterState } from "@tanstack/react-router";
import { ChevronDown, Plus } from "lucide-react";
import { type ReactNode, useEffect, useState } from "react";
import { DbError } from "../data/db";
import type { Flight } from "../data/flights";
import { isOnline, OfflineError } from "../data/offline";
import {
  useAirlines,
  useAirports,
  useCompanions,
  useCreateCompanion,
  useLoyalty,
  useSaveFlight,
} from "../data/queries";
import {
  emptyForm,
  type FormErr,
  type FormValues,
  formFromFlight,
  validate,
} from "../lib/flightForm";
import { CABINS, MILES, STATUSES } from "../lib/flights";
import { m, useLocale } from "../lib/i18n";
import { airlineLabel, airportLabel } from "../lib/reference";
import { createStore, toast, useStore } from "../lib/store";
import { AirlinePicker, AirportPicker } from "./AirportPicker";
import { cabinLabel, milesLabel, statusLabel } from "./BoardingPass";
import { Sheet } from "./Sheet";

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

const field =
  "w-full rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-base outline-none focus:border-accent";

function Field({
  label,
  error,
  children,
}: {
  label: string;
  error?: FormErr;
  children: ReactNode;
}) {
  return (
    <div className="flex min-w-0 flex-col gap-1">
      <span className="px-1 text-xs font-medium text-muted">{label}</span>
      {children}
      {error && <span className="px-1 text-xs text-red-400">{formErrText(error)}</span>}
    </div>
  );
}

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
    <FlightForm
      key={cur === "new" ? "new" : cur.id}
      flight={cur === "new" ? undefined : cur}
      onClose={() => flightForm.set(null)}
    />
  );
}

const today = () => new Date().toLocaleDateString("sv-SE");

function FlightForm({ flight, onClose }: { flight?: Flight; onClose: () => void }) {
  const locale = useLocale();
  const airports = useAirports().data;
  const airlines = useAirlines().data;
  const companions = useCompanions().data ?? [];
  const programs = useLoyalty().data ?? [];
  const save = useSaveFlight();
  const addCompanion = useCreateCompanion();
  const [v, setV] = useState<FormValues>(() =>
    flight ? formFromFlight(flight) : emptyForm(today()),
  );
  const [errors, setErrors] = useState<Partial<Record<keyof FormValues, FormErr>>>({});
  const [picking, setPicking] = useState<"dep" | "arr" | "airline" | "operatingAirline" | null>(
    null,
  );
  const [more, setMore] = useState(
    Boolean(flight?.operating_airline || flight?.aircraft || flight?.notes || flight?.fare_class),
  );
  const [newName, setNewName] = useState("");

  const set = <K extends keyof FormValues>(k: K, val: FormValues[K]) => {
    setV((p) => ({ ...p, [k]: val }));
    setErrors((e) => ({ ...e, [k]: undefined }));
  };

  const submit = () => {
    if (!airports) return;
    // офлайн — не закрываем шторку, чтобы не потерять введённое
    if (!isOnline()) return toast(m.errOffline());
    const r = validate(v, airports.get);
    if (!r.ok) {
      setErrors(r.errors);
      if (r.errors.operatingAirline || r.errors.operatingFlightNo || r.errors.fareClass)
        setMore(true);
      return;
    }
    save.mutate(
      { id: flight?.id, input: r.input, companionIds: r.companionIds },
      { onError: (e) => toast(saveErrorText(e)) },
    );
    onClose();
  };

  const airportBtn = (k: "dep" | "arr", label: string) => {
    const a = v[k] ? airports?.get(v[k]) : undefined;
    return (
      <Field label={label} error={errors[k]}>
        <button
          type="button"
          onClick={() => setPicking(k)}
          className={`${field} flex min-h-[74px] flex-col items-start text-left`}
        >
          <span className={`font-mono text-2xl font-bold ${v[k] ? "" : "text-muted"}`}>
            {v[k] || "———"}
          </span>
          <span className="w-full truncate text-xs text-muted">
            {a ? airportLabel(a, locale).city : m.searchAirport()}
          </span>
        </button>
      </Field>
    );
  };

  const airlineBtn = (k: "airline" | "operatingAirline", label: string) => {
    const a = v[k] ? airlines?.get(v[k]) : undefined;
    return (
      <Field label={label} error={errors[k]}>
        <button
          type="button"
          onClick={() => setPicking(k)}
          className={`${field} flex items-center gap-2 text-left`}
        >
          <span className={`font-mono font-semibold ${v[k] ? "text-accent" : "text-muted"}`}>
            {v[k] || "——"}
          </span>
          <span className="min-w-0 flex-1 truncate text-sm text-muted">
            {a ? airlineLabel(a, locale) : v[k] ? "" : m.searchAirline()}
          </span>
        </button>
      </Field>
    );
  };

  const title = flight ? m.editFlight() : m.newFlight();
  if (picking)
    return (
      <Sheet open tall onClose={() => setPicking(null)} title={title}>
        {picking === "dep" || picking === "arr" ? (
          <AirportPicker
            onPick={(a) => {
              set(picking, a.iata);
              setPicking(null);
            }}
            onCancel={() => setPicking(null)}
          />
        ) : (
          <AirlinePicker
            onPick={(a) => {
              set(picking, a.iata);
              setPicking(null);
            }}
            onCancel={() => setPicking(null)}
          />
        )}
      </Sheet>
    );

  return (
    <Sheet
      open
      onClose={onClose}
      title={title}
      footer={
        <button
          type="button"
          onClick={submit}
          disabled={!airports}
          className="w-full rounded-2xl bg-linear-to-br from-accent to-accent2 py-3.5 text-base font-semibold text-on-accent active:scale-[0.98] transition-transform disabled:opacity-60"
        >
          {airports ? m.save() : m.loading()}
        </button>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        <div className="grid grid-cols-2 gap-3">
          {airportBtn("dep", m.from())}
          {airportBtn("arr", m.to())}
        </div>

        <div className="grid grid-cols-[1fr_auto] gap-3">
          <Field label={m.departure()} error={errors.depDate}>
            <input
              type="date"
              className={field}
              value={v.depDate}
              onChange={(e) => {
                const d = e.target.value;
                set("depDate", d);
                if (v.status !== "cancelled") set("status", d && d < today() ? "flown" : "planned");
              }}
            />
          </Field>
          <Field label={m.time()} error={errors.depTime}>
            <input
              type="time"
              className={field}
              value={v.depTime}
              onChange={(e) => set("depTime", e.target.value)}
            />
          </Field>
          <Field label={m.arrival()} error={errors.arrDate}>
            <input
              type="date"
              className={field}
              value={v.arrDate}
              onFocus={() => !v.arrDate && set("arrDate", v.depDate)}
              onChange={(e) => set("arrDate", e.target.value)}
            />
          </Field>
          <Field label={m.time()} error={errors.arrTime}>
            <input
              type="time"
              className={field}
              value={v.arrTime}
              onChange={(e) => {
                set("arrTime", e.target.value);
                if (!v.arrDate) set("arrDate", v.depDate);
              }}
            />
          </Field>
        </div>

        <div className="grid grid-cols-[1.4fr_1fr] gap-3">
          {airlineBtn("airline", m.airline())}
          <Field label={m.flightNo()} error={errors.flightNo}>
            <input
              className={`${field} font-mono`}
              inputMode="text"
              autoCapitalize="characters"
              autoCorrect="off"
              placeholder="260"
              value={v.flightNo}
              onChange={(e) => set("flightNo", e.target.value)}
            />
          </Field>
        </div>

        <Field label={m.cabin()}>
          <Segmented
            value={v.cabin}
            options={CABINS}
            label={cabinLabel}
            onChange={(c) => set("cabin", c)}
            cols={2}
          />
        </Field>

        <Field label={m.seat()} error={errors.seat}>
          <input
            className={`${field} font-mono`}
            autoCapitalize="characters"
            autoCorrect="off"
            placeholder="12A"
            value={v.seat}
            onChange={(e) => set("seat", e.target.value)}
          />
        </Field>

        <Field label={m.status()}>
          <Segmented
            value={v.status}
            options={STATUSES}
            label={statusLabel}
            onChange={(s) => set("status", s)}
          />
        </Field>

        <Field label={m.companions()}>
          <div className="flex flex-wrap gap-2">
            {companions.map((c) => {
              const on = v.companionIds.includes(c.id);
              return (
                <button
                  key={c.id}
                  type="button"
                  aria-pressed={on}
                  onClick={() =>
                    set(
                      "companionIds",
                      on ? v.companionIds.filter((x) => x !== c.id) : [...v.companionIds, c.id],
                    )
                  }
                  className={`rounded-pill border px-3.5 py-2 text-sm ${
                    on ? "border-accent bg-accent text-on-accent" : "border-line"
                  }`}
                >
                  {c.name}
                </button>
              );
            })}
            <form
              className="flex min-w-40 flex-1 items-center gap-1 rounded-pill border border-dashed border-line pl-3.5"
              onSubmit={(e) => {
                e.preventDefault();
                const name = newName.trim();
                if (!name) return;
                const ex = companions.find((c) => c.name.toLowerCase() === name.toLowerCase());
                if (ex) {
                  if (!v.companionIds.includes(ex.id))
                    set("companionIds", [...v.companionIds, ex.id]);
                  setNewName("");
                  return;
                }
                addCompanion.mutate(name, {
                  onSuccess: (c) => {
                    setV((p) => ({ ...p, companionIds: [...p.companionIds, c.id] }));
                    setNewName("");
                  },
                  onError: () => toast(m.errSave()),
                });
              }}
            >
              <input
                className="min-w-0 flex-1 bg-transparent py-2 text-base outline-none"
                placeholder={m.addCompanion()}
                aria-label={m.addCompanion()}
                enterKeyHint="done"
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
              />
              <button
                type="submit"
                aria-label={m.add()}
                className="grid size-9 place-items-center text-accent"
              >
                <Plus size={18} />
              </button>
            </form>
          </div>
        </Field>

        <fieldset className="glass flex flex-col gap-3 rounded-2xl p-3">
          <legend className="sr-only">{m.miles()}</legend>
          <Field label={m.miles()}>
            <Segmented
              value={v.milesStatus}
              options={MILES}
              label={milesLabel}
              onChange={(s) => set("milesStatus", s)}
              cols={2}
            />
          </Field>
          {v.milesStatus !== "none" && (
            <div className="grid grid-cols-2 gap-3">
              <Field label={m.milesAmount()} error={errors.milesAmount}>
                <input
                  className={field}
                  inputMode="numeric"
                  pattern="[0-9]*"
                  value={v.milesAmount}
                  onChange={(e) => set("milesAmount", e.target.value)}
                />
              </Field>
              <Field label={m.program()}>
                <select
                  className={field}
                  value={v.programId}
                  onChange={(e) => set("programId", e.target.value)}
                >
                  <option value="">{m.noProgram()}</option>
                  {programs.map((p) => (
                    <option key={p.id} value={p.id}>
                      {p.name}
                    </option>
                  ))}
                </select>
              </Field>
            </div>
          )}
        </fieldset>

        <button
          type="button"
          onClick={() => setMore(!more)}
          aria-expanded={more}
          className="flex items-center gap-1 self-start text-sm text-accent"
        >
          {m.moreFields()}
          <ChevronDown size={16} className={`transition-transform ${more ? "rotate-180" : ""}`} />
        </button>
        {more && (
          <div className="flex flex-col gap-4">
            <div className="grid grid-cols-[1.4fr_1fr] gap-3">
              {airlineBtn("operatingAirline", m.operatedBy())}
              <Field label={m.flightNo()} error={errors.operatingFlightNo}>
                <input
                  className={`${field} font-mono`}
                  autoCapitalize="characters"
                  autoCorrect="off"
                  value={v.operatingFlightNo}
                  onChange={(e) => set("operatingFlightNo", e.target.value)}
                />
              </Field>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <Field label={m.fareClass()} error={errors.fareClass}>
                <input
                  className={`${field} font-mono`}
                  autoCapitalize="characters"
                  maxLength={2}
                  value={v.fareClass}
                  onChange={(e) => set("fareClass", e.target.value)}
                />
              </Field>
              <Field label={m.aircraft()} error={errors.aircraft}>
                <input
                  className={field}
                  placeholder="A350-900"
                  value={v.aircraft}
                  onChange={(e) => set("aircraft", e.target.value)}
                />
              </Field>
            </div>
            <Field label={m.notes()} error={errors.notes}>
              <textarea
                className={`${field} min-h-24`}
                value={v.notes}
                onChange={(e) => set("notes", e.target.value)}
              />
            </Field>
          </div>
        )}
      </div>
    </Sheet>
  );
}
