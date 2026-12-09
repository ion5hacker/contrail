// Вкладка «Мили»: итоги по программам, незаявленные с дедлайном, ожидающие начисления;
// быстрые действия «Заявлено» / «Начислено» с оптимистичным обновлением.
import { Link } from "@tanstack/react-router";
import { BadgeCheck, CircleAlert, Clock } from "lucide-react";
import { useState } from "react";
import type { Flight } from "../data/flights";
import type { LoyaltyProgram } from "../data/loyalty";
import { useSetMiles } from "../data/queries";
import { flightCode } from "../lib/flights";
import { formatDate, formatLocalDate, formatNumber, m, useLocale } from "../lib/i18n";
import { awaitingCredit, type MilesTodo, milesByProgram, milesTodo } from "../lib/stats";
import { toast } from "../lib/store";
import { saveErrorText } from "./FlightForm";
import { Sheet } from "./Sheet";

const btn = "shrink-0 rounded-pill px-3.5 py-2 text-sm font-semibold active:scale-95 transition";

export function MilesPanel({
  flights,
  programs,
}: {
  flights: Flight[];
  programs: LoyaltyProgram[];
}) {
  const locale = useLocale();
  const [now] = useState(() => Date.now());
  const setMiles = useSetMiles();
  const [credit, setCredit] = useState<Flight | null>(null);
  const totals = milesByProgram(flights, programs, now);
  const todo = milesTodo(flights, programs, now);
  const waiting = awaitingCredit(flights);
  const prog = (id: string | null) => programs.find((p) => p.id === id);
  const onError = (e: unknown) => toast(saveErrorText(e));

  const claim = (f: Flight) => {
    setMiles.mutate({ id: f.id, patch: { miles_status: "claimed" } }, { onError });
    toast(m.milesMarkedClaimed(), "info");
  };

  return (
    <>
      <section className="mb-5">
        <h2 className="mb-2 px-1 text-sm font-medium text-muted">{m.loyaltyPrograms()}</h2>
        {totals.length === 0 ? (
          <div className="glass rounded-card p-4 text-sm">
            <p className="text-muted">{m.milesNoPrograms()}</p>
            <Link to="/profile" className="mt-2 inline-block text-accent">
              {m.milesAddProgram()}
            </Link>
          </div>
        ) : (
          <ul className="flex flex-col gap-3">
            {totals.map((t) => {
              const p = prog(t.id);
              return (
                <li key={t.id ?? "none"} className="glass rounded-card p-4">
                  <div className="flex items-center gap-2">
                    <span
                      className="size-3 shrink-0 rounded-full"
                      style={{ background: p?.color ?? "var(--muted)" }}
                    />
                    <span className="min-w-0 flex-1 truncate font-semibold">
                      {p?.name ?? m.noProgram()}
                    </span>
                    {p?.airline_iata && (
                      <span className="font-mono text-sm text-muted">{p.airline_iata}</span>
                    )}
                  </div>
                  <p className="mt-2 text-2xl font-bold">
                    {formatNumber(t.credited, locale)}{" "}
                    <span className="text-sm font-normal text-muted">{m.milesCredited()}</span>
                  </p>
                  {(t.pendingFlights > 0 || t.todo > 0) && (
                    <p className="mt-1 flex flex-wrap gap-x-3 text-sm text-muted">
                      {t.pendingFlights > 0 && (
                        <span>
                          {t.pending
                            ? m.milesPendingAmount({ amount: formatNumber(t.pending, locale) })
                            : m.milesPendingFlights({ count: t.pendingFlights })}
                        </span>
                      )}
                      {t.todo > 0 && (
                        <span className="text-amber-500">
                          {m.unclaimedBanner({ count: t.todo })}
                        </span>
                      )}
                    </p>
                  )}
                </li>
              );
            })}
          </ul>
        )}
      </section>

      <section className="mb-5">
        <h2 className="mb-2 px-1 text-sm font-medium text-muted">{m.milesToClaim()}</h2>
        {todo.length === 0 ? (
          <p className="glass flex items-center gap-2 rounded-card p-4 text-sm">
            <BadgeCheck size={20} className="shrink-0 text-emerald-500" />
            {m.milesAllClaimed()}
          </p>
        ) : (
          <ul className="flex flex-col gap-3">
            {todo.map((t) => (
              <li key={t.f.id} className="glass rounded-card p-4">
                <FlightLine f={t.f} program={prog(t.f.loyalty_program_id)?.name} />
                <Deadline t={t} locale={locale} />
                <div className="mt-3 flex gap-2">
                  <button
                    type="button"
                    onClick={() => claim(t.f)}
                    className={`${btn} bg-linear-to-r from-accent to-accent2 text-on-accent`}
                  >
                    {m.milesActionClaimed()}
                  </button>
                  <button
                    type="button"
                    onClick={() => setCredit(t.f)}
                    className={`${btn} border border-line`}
                  >
                    {m.milesActionCredited()}
                  </button>
                </div>
              </li>
            ))}
          </ul>
        )}
      </section>

      {waiting.length > 0 && (
        <section className="mb-5">
          <h2 className="mb-2 px-1 text-sm font-medium text-muted">{m.milesWaiting()}</h2>
          <ul className="flex flex-col gap-3">
            {waiting.map((f) => (
              <li key={f.id} className="glass flex items-center gap-3 rounded-card p-4">
                <div className="min-w-0 flex-1">
                  <FlightLine f={f} program={prog(f.loyalty_program_id)?.name} />
                  {f.miles_amount ? (
                    <p className="mt-1 text-sm text-muted">
                      {m.milesExpected({ amount: formatNumber(f.miles_amount, locale) })}
                    </p>
                  ) : null}
                </div>
                <button
                  type="button"
                  onClick={() => setCredit(f)}
                  className={`${btn} border border-line`}
                >
                  {m.milesActionCredited()}
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}

      {credit && (
        <CreditSheet
          f={credit}
          onClose={() => setCredit(null)}
          onSave={(amount) => {
            setMiles.mutate(
              { id: credit.id, patch: { miles_status: "credited", miles_amount: amount } },
              { onError },
            );
            setCredit(null);
            toast(m.milesMarkedCredited(), "info");
          }}
        />
      )}
    </>
  );
}

function FlightLine({ f, program }: { f: Flight; program?: string }) {
  const locale = useLocale();
  return (
    <Link
      to="/flights/$id"
      params={{ id: f.id }}
      className="block min-w-0"
      aria-label={`${m.openFlight()}: ${flightCode(f)}`}
    >
      <span className="flex items-baseline gap-2">
        <span className="font-mono font-semibold">
          {f.dep_iata} → {f.arr_iata}
        </span>
        <span className="font-mono text-sm text-muted">{flightCode(f)}</span>
      </span>
      <span className="block truncate text-sm text-muted">
        {formatLocalDate(f.dep_local, { dateStyle: "medium" }, locale)}
        {program ? ` · ${program}` : ""}
      </span>
    </Link>
  );
}

function Deadline({ t, locale }: { t: MilesTodo; locale: string }) {
  if (t.deadline === undefined)
    return <p className="mt-2 text-sm text-muted">{m.milesNoDeadline()}</p>;
  const date = formatDate(t.deadline, { dateStyle: "medium" }, locale as never);
  const soon = (t.daysLeft ?? 0) <= 30;
  return (
    <p
      className={`mt-2 flex items-center gap-1.5 text-sm ${
        t.overdue ? "text-red-400" : soon ? "text-amber-500" : "text-muted"
      }`}
    >
      {t.overdue ? <CircleAlert size={16} /> : <Clock size={16} />}
      {t.overdue
        ? m.claimOverdue({ date })
        : `${m.claimBy({ date })} · ${m.milesDaysLeft({ count: t.daysLeft ?? 0 })}`}
    </p>
  );
}

function CreditSheet({
  f,
  onClose,
  onSave,
}: {
  f: Flight;
  onClose: () => void;
  onSave: (amount: number | null) => void;
}) {
  const [v, setV] = useState(f.miles_amount ? String(f.miles_amount) : "");
  const ok = v === "" || /^\d{1,7}$/.test(v);
  return (
    <Sheet
      open
      onClose={onClose}
      title={m.milesActionCredited()}
      footer={
        <button
          type="button"
          disabled={!ok}
          onClick={() => onSave(v ? Number(v) : null)}
          className="w-full rounded-2xl bg-linear-to-br from-accent to-accent2 py-3.5 font-semibold text-on-accent disabled:opacity-50"
        >
          {m.save()}
        </button>
      }
    >
      <p className="mb-3 font-mono">
        {f.dep_iata} → {f.arr_iata} · {flightCode(f)}
      </p>
      <label className="flex flex-col gap-1">
        <span className="px-1 text-xs font-medium text-muted">{m.milesAmount()}</span>
        <input
          // biome-ignore lint/a11y/noAutofocus: шторка открыта ради этого поля
          autoFocus
          inputMode="numeric"
          className="w-full rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-base outline-none focus:border-accent"
          value={v}
          onChange={(e) => setV(e.target.value.replace(/\D/g, ""))}
        />
      </label>
      {!ok && <p className="mt-1 px-1 text-sm text-red-400">{m.errNumber()}</p>}
    </Sheet>
  );
}
