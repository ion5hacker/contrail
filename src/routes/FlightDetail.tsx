import { useQuery } from "@tanstack/react-query";
import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronLeft, FileText, Pencil, Trash2 } from "lucide-react";
import type { ReactNode } from "react";
import {
  Chip,
  cabinLabel,
  milesLabel,
  statusLabel,
  useFlightLabels,
} from "../components/BoardingPass";
import { openFlightForm, saveErrorText } from "../components/forms";
import { RouteArc } from "../components/RouteArc";
import { iconBtn, Screen } from "../components/Screen";
import { ErrorCard, Skeleton } from "../components/States";
import { type Flight, ticketUrl } from "../data/flights";
import { isOnline } from "../data/offline";
import {
  useAirlines,
  useCompanions,
  useDeleteFlight,
  useFlights,
  useLoyalty,
} from "../data/queries";
import { useUnit } from "../data/useProfile";
import { claimDeadline, flightCode, needsMiles } from "../lib/flights";
import { dayShift, formatDistance } from "../lib/geo";
import {
  formatDate,
  formatDuration,
  formatLocalDate,
  formatNumber,
  localTime,
  m,
  useLocale,
} from "../lib/i18n";
import { useDesktop } from "../lib/media";
import { airlineLabel } from "../lib/reference";
import { toast } from "../lib/store";

export const BackLink = ({
  to,
  label,
}: {
  to: "/flights" | "/profile" | "/companions";
  label: string;
}) => (
  <Link to={to} className="-mt-2 mb-3 flex items-center gap-1 self-start text-accent">
    <ChevronLeft size={20} /> {label}
  </Link>
);

function Cell({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="min-w-0">
      <p className="text-xs text-muted">{label}</p>
      <p className="truncate">{children}</p>
    </div>
  );
}

export function FlightDetail({ id }: { id: string }) {
  const q = useFlights();
  const f = q.data?.find((x) => x.id === id);
  // на десктопе список рядом — «назад» не нужен
  const desktop = useDesktop();
  return (
    <Screen title={f ? flightCode(f) : ""} action={f && <Actions f={f} />}>
      {!desktop && <BackLink to="/flights" label={m.tabFlights()} />}
      {f ? (
        <Detail f={f} />
      ) : q.isPending && !q.isError ? (
        <Skeleton rows={2} height="h-48" />
      ) : q.isError && !q.data ? (
        <ErrorCard onRetry={() => q.refetch()} />
      ) : (
        <p className="text-muted">{m.flightNotFound()}</p>
      )}
    </Screen>
  );
}

function Actions({ f }: { f: Flight }) {
  const del = useDeleteFlight();
  const nav = useNavigate();
  return (
    <>
      <button
        type="button"
        className={iconBtn}
        aria-label={m.change()}
        onClick={() => openFlightForm(f)}
      >
        <Pencil size={18} />
      </button>
      <button
        type="button"
        className={`${iconBtn} text-red-400`}
        aria-label={m.delete()}
        onClick={() => {
          if (!isOnline()) return toast(m.errOffline());
          if (!confirm(m.confirmDeleteFlight())) return;
          del.mutate(f.id, { onError: (e) => toast(saveErrorText(e)) });
          nav({ to: "/flights" });
        }}
      >
        <Trash2 size={18} />
      </button>
    </>
  );
}

function Detail({ f }: { f: Flight }) {
  const locale = useLocale();
  const unit = useUnit();
  const l = useFlightLabels(f);
  const al = useAirlines().data;
  const companions = (useCompanions().data ?? []).filter((c) => f.companion_ids.includes(c.id));
  const program = useLoyalty().data?.find((p) => p.id === f.loyalty_program_id);
  const ticket = useQuery({
    queryKey: ["ticket", f.booking_id],
    queryFn: () => ticketUrl(f.booking_id),
    enabled: !!f.booking_id,
    staleTime: 5 * 60_000,
  });
  const now = Date.now();
  const deadline =
    f.miles_status === "not_claimed" ? claimDeadline(f, program?.claim_window_days) : undefined;
  const shift = f.arr_local ? dayShift(f.dep_local, f.arr_local) : 0;
  const op =
    f.operating_airline && f.operating_airline !== f.marketing_airline ? f.operating_airline : null;
  const opAirline = op ? al?.get(op) : undefined;
  const opName = opAirline ? airlineLabel(opAirline, locale) : op;

  const end = (code: string, city: string, name: string, local: string | null, right?: boolean) => (
    <div className={`min-w-0 flex-1 ${right ? "text-right" : ""}`}>
      <p className="font-mono text-4xl font-bold">{code}</p>
      <p className="truncate font-medium">{city}</p>
      <p className="truncate text-xs text-muted">{name}</p>
      {local && (
        <>
          <p className="mt-2 font-mono text-xl">{localTime(local)}</p>
          <p className="text-xs text-muted">
            {formatLocalDate(local, { dateStyle: "medium" }, locale)}
          </p>
        </>
      )}
    </div>
  );

  return (
    <div className="flex flex-col gap-4">
      <section className="glass overflow-hidden rounded-card shadow-card">
        {l.dep && l.arr && (
          <RouteArc
            from={l.dep}
            to={l.arr}
            fromLabel={f.dep_iata}
            toLabel={f.arr_iata}
            className="w-full bg-surface lg:max-h-56"
          />
        )}
        <div className="flex gap-3 p-4">
          {end(f.dep_iata, l.depCity, l.depName, f.dep_local)}
          {end(f.arr_iata, l.arrCity, l.arrName, f.arr_local, true)}
        </div>
        <p className="px-4 pb-3 text-xs text-muted">
          {m.localTimeNote()}
          {shift ? ` · ${shift > 0 ? "+" : ""}${shift}` : ""}
        </p>
      </section>

      <section className="glass grid grid-cols-2 gap-x-4 gap-y-3 rounded-card p-4">
        <Cell label={m.airline()}>{l.airline}</Cell>
        <Cell label={m.status()}>{statusLabel(f.status)}</Cell>
        {f.duration_min ? (
          <Cell label={m.duration()}>{formatDuration(f.duration_min, locale)}</Cell>
        ) : null}
        {f.distance_km ? (
          <Cell label={m.distance()}>{formatDistance(f.distance_km, unit, locale)}</Cell>
        ) : null}
        <Cell label={m.cabin()}>
          {cabinLabel(f.cabin)}
          {f.fare_class ? ` · ${f.fare_class}` : ""}
        </Cell>
        {f.seat && <Cell label={m.seat()}>{f.seat}</Cell>}
        {f.aircraft && <Cell label={m.aircraft()}>{f.aircraft}</Cell>}
        {op && (
          <Cell label={m.operatedBy()}>
            {opName} {f.operating_flight_no ?? ""}
          </Cell>
        )}
      </section>

      <section className="glass rounded-card p-4">
        <div className="mb-2 flex items-center gap-2">
          <h2 className="flex-1 text-sm font-medium text-muted">{m.miles()}</h2>
          <Chip tone={needsMiles(f, now) ? "warn" : f.miles_status === "credited" ? "ok" : "muted"}>
            {milesLabel(f.miles_status)}
          </Chip>
        </div>
        {f.miles_status !== "none" && (
          <div className="grid grid-cols-2 gap-3">
            <Cell label={m.milesAmount()}>
              {f.miles_amount ? formatNumber(f.miles_amount, locale) : "—"}
            </Cell>
            <Cell label={m.program()}>{program?.name ?? m.noProgram()}</Cell>
          </div>
        )}
        {deadline && (
          <p className={`mt-2 text-sm ${deadline < now ? "text-red-400" : "text-amber-500"}`}>
            {(deadline < now ? m.claimOverdue : m.claimBy)({
              date: formatDate(deadline, { dateStyle: "medium" }, locale),
            })}
          </p>
        )}
      </section>

      {companions.length > 0 && (
        <section className="glass rounded-card p-4">
          <h2 className="mb-2 text-sm font-medium text-muted">{m.companions()}</h2>
          <div className="flex flex-wrap gap-2">
            {companions.map((c) => (
              <Link
                key={c.id}
                to="/companions/$id"
                params={{ id: c.id }}
                className="rounded-pill border border-line px-3.5 py-2 text-sm"
              >
                {c.name}
              </Link>
            ))}
          </div>
        </section>
      )}

      {f.notes && (
        <section className="glass rounded-card p-4">
          <h2 className="mb-1 text-sm font-medium text-muted">{m.notes()}</h2>
          <p className="whitespace-pre-wrap">{f.notes}</p>
        </section>
      )}

      {ticket.data && (
        <a
          href={ticket.data}
          target="_blank"
          rel="noreferrer"
          className="glass flex items-center gap-3 rounded-card p-4 text-accent"
        >
          <FileText size={20} /> {m.ticketPdf()}
        </a>
      )}
    </div>
  );
}
