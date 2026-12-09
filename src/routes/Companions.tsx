import { Link, useNavigate } from "@tanstack/react-router";
import { ChevronRight, Trash2, Users } from "lucide-react";
import { useState } from "react";
import { BoardingPass } from "../components/BoardingPass";
import { saveErrorText } from "../components/FlightForm";
import { iconBtn, Screen } from "../components/Screen";
import { ErrorCard, Skeleton } from "../components/States";
import { isOnline } from "../data/offline";
import { useCompanions, useDeleteCompanion, useFlights, useUpdateCompanion } from "../data/queries";
import { useUnit } from "../data/useProfile";
import { depUtc } from "../lib/flights";
import { formatDistance } from "../lib/geo";
import { m, useLocale } from "../lib/i18n";
import { toast } from "../lib/store";
import { BackLink } from "./FlightDetail";

export function Companions() {
  const list = useCompanions();
  const flights = useFlights().data ?? [];
  const count = (id: string) =>
    flights.filter((f) => f.status !== "cancelled" && f.companion_ids.includes(id)).length;
  return (
    <Screen title={m.companions()}>
      <BackLink to="/profile" label={m.tabProfile()} />
      {list.isPending && !list.isError && <Skeleton rows={3} height="h-16" />}
      {list.isError && !list.data && <ErrorCard onRetry={() => list.refetch()} />}
      {list.data?.length === 0 && (
        <div className="glass flex flex-col items-center gap-3 rounded-card p-6 text-center text-muted">
          <Users size={32} />
          <p>{m.noCompanions()}</p>
        </div>
      )}
      {!!list.data?.length && (
        <ul className="glass divide-y divide-line overflow-hidden rounded-card">
          {list.data.map((c) => (
            <li key={c.id}>
              <Link
                to="/companions/$id"
                params={{ id: c.id }}
                className="flex items-center gap-3 px-4 py-3.5"
              >
                <span className="grid size-10 place-items-center rounded-full bg-linear-to-br from-accent to-accent2 font-semibold text-on-accent">
                  {c.name.slice(0, 1).toUpperCase()}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate">{c.name}</span>
                  <span className="block text-sm text-muted">
                    {m.sharedFlights({ count: count(c.id) })}
                  </span>
                </span>
                <ChevronRight size={20} className="text-muted" />
              </Link>
            </li>
          ))}
        </ul>
      )}
    </Screen>
  );
}

export function CompanionDetail({ id }: { id: string }) {
  const locale = useLocale();
  const unit = useUnit();
  const nav = useNavigate();
  const c = useCompanions().data?.find((x) => x.id === id);
  const all = useFlights().data ?? [];
  const update = useUpdateCompanion();
  const del = useDeleteCompanion();
  const [name, setName] = useState<string | null>(null);
  const flights = all
    .filter((f) => f.companion_ids.includes(id))
    .sort((a, b) => depUtc(b) - depUtc(a));
  const flown = flights.filter((f) => f.status !== "cancelled");
  const km = flown.reduce((s, f) => s + (f.distance_km ?? 0), 0);

  return (
    <Screen
      title={c?.name ?? ""}
      action={
        c && (
          <button
            type="button"
            className={`${iconBtn} text-red-400`}
            aria-label={m.delete()}
            onClick={() => {
              if (!isOnline()) return toast(m.errOffline());
              if (!confirm(m.confirmDeleteCompanion())) return;
              del.mutate(id, { onError: (e) => toast(saveErrorText(e)) });
              nav({ to: "/companions" });
            }}
          >
            <Trash2 size={18} />
          </button>
        )
      }
    >
      <BackLink to="/companions" label={m.companions()} />
      {!c ? (
        <p className="text-muted">{m.loading()}</p>
      ) : (
        <div className="flex flex-col gap-4">
          <form
            className="glass flex items-center gap-2 rounded-card p-3"
            onSubmit={(e) => {
              e.preventDefault();
              if (name?.trim())
                update.mutate(
                  { id, name: name.trim(), note: c.note },
                  { onError: (er) => toast(saveErrorText(er)) },
                );
              setName(null);
            }}
          >
            <input
              className="min-w-0 flex-1 rounded-xl bg-transparent px-2 py-2 text-base outline-none focus:bg-surface2"
              aria-label={m.companionName()}
              value={name ?? c.name}
              onChange={(e) => setName(e.target.value)}
            />
            {name !== null && name !== c.name && (
              <button
                type="submit"
                className="rounded-pill bg-accent px-4 py-2 text-sm text-on-accent"
              >
                {m.save()}
              </button>
            )}
          </form>
          <div className="grid grid-cols-2 gap-3">
            <div className="glass rounded-card p-4">
              <p className="text-lg leading-tight font-bold">
                {m.sharedFlights({ count: flown.length })}
              </p>
            </div>
            <div className="glass rounded-card p-4">
              <p className="text-2xl font-bold">{formatDistance(km, unit, locale)}</p>
              <p className="text-sm text-muted">{m.together()}</p>
            </div>
          </div>
          {flights.map((f) => (
            <BoardingPass key={f.id} f={f} unit={unit} />
          ))}
        </div>
      )}
    </Screen>
  );
}
