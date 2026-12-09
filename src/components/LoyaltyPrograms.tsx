import { Plus } from "lucide-react";
import { useState } from "react";
import type { LoyaltyProgram } from "../data/loyalty";
import { isOnline } from "../data/offline";
import { useDeleteLoyalty, useFlights, useLoyalty, useSaveLoyalty } from "../data/queries";
import { formatNumber, m, useLocale } from "../lib/i18n";
import { toast } from "../lib/store";
import { Segmented, saveErrorText } from "./FlightForm";
import { Sheet } from "./Sheet";

const ALLIANCES = ["", "Star Alliance", "oneworld", "SkyTeam"] as const;
const COLORS = ["#38bdf8", "#f0abfc", "#34d399", "#fbbf24", "#f87171", "#a78bfa"];
const field =
  "w-full rounded-2xl border border-line bg-surface2 px-3.5 py-3 text-base outline-none focus:border-accent";

export function LoyaltyPrograms() {
  const locale = useLocale();
  const list = useLoyalty().data ?? [];
  const flights = useFlights().data ?? [];
  const [edit, setEdit] = useState<LoyaltyProgram | "new" | null>(null);
  const credited = (id: string) =>
    flights
      .filter((f) => f.loyalty_program_id === id && f.miles_status === "credited")
      .reduce((s, f) => s + (f.miles_amount ?? 0), 0);
  return (
    <section className="glass mb-4 rounded-card p-4">
      <div className="mb-2 flex items-center">
        <h2 className="flex-1 text-sm font-medium text-muted">{m.loyaltyPrograms()}</h2>
        <button
          type="button"
          onClick={() => setEdit("new")}
          aria-label={m.newProgram()}
          className="grid size-8 place-items-center rounded-full bg-surface2 text-accent"
        >
          <Plus size={18} />
        </button>
      </div>
      {!list.length && <p className="text-sm text-muted">{m.noPrograms()}</p>}
      <ul className="flex flex-col">
        {list.map((p) => (
          <li key={p.id}>
            <button
              type="button"
              onClick={() => setEdit(p)}
              className="flex w-full items-center gap-3 py-2.5 text-left"
            >
              <span
                className="size-3 shrink-0 rounded-full"
                style={{ background: p.color ?? "var(--accent)" }}
              />
              <span className="min-w-0 flex-1">
                <span className="block truncate">{p.name}</span>
                <span className="block truncate text-sm text-muted">
                  {[p.airline_iata, p.alliance].filter(Boolean).join(" · ")}
                </span>
              </span>
              <span className="font-mono text-sm">{formatNumber(credited(p.id), locale)}</span>
            </button>
          </li>
        ))}
      </ul>
      {edit && (
        <LoyaltyEditor p={edit === "new" ? undefined : edit} onClose={() => setEdit(null)} />
      )}
    </section>
  );
}

function LoyaltyEditor({ p, onClose }: { p?: LoyaltyProgram; onClose: () => void }) {
  const save = useSaveLoyalty();
  const del = useDeleteLoyalty();
  const [name, setName] = useState(p?.name ?? "");
  const [airline, setAirline] = useState(p?.airline_iata ?? "");
  const [alliance, setAlliance] = useState<(typeof ALLIANCES)[number]>(
    (ALLIANCES as readonly string[]).includes(p?.alliance ?? "")
      ? ((p?.alliance ?? "") as never)
      : "",
  );
  const [days, setDays] = useState(String(p?.claim_window_days ?? 180));
  const [color, setColor] = useState(p?.color ?? COLORS[0]);
  const ok =
    name.trim() && /^\d{1,4}$/.test(days) && Number(days) > 0 && /^([A-Z0-9]{2})?$/.test(airline);
  const onErr = (e: unknown) => toast(saveErrorText(e));
  return (
    <Sheet
      open
      onClose={onClose}
      title={p ? p.name : m.newProgram()}
      footer={
        <div className="flex gap-2">
          {p && (
            <button
              type="button"
              onClick={() => {
                if (!isOnline()) return toast(m.errOffline());
                if (!confirm(m.confirmDeleteProgram())) return;
                del.mutate(p.id, { onError: onErr });
                onClose();
              }}
              className="rounded-2xl border border-line px-4 text-red-400"
            >
              {m.delete()}
            </button>
          )}
          <button
            type="button"
            disabled={!ok}
            onClick={() => {
              save.mutate(
                {
                  id: p?.id ?? null,
                  input: {
                    name: name.trim(),
                    airline_iata: airline || null,
                    alliance: alliance || null,
                    claim_window_days: Number(days),
                    color,
                  },
                },
                { onError: onErr },
              );
              onClose();
            }}
            className="flex-1 rounded-2xl bg-linear-to-br from-accent to-accent2 py-3.5 font-semibold text-on-accent disabled:opacity-50"
          >
            {m.save()}
          </button>
        </div>
      }
    >
      <div className="flex flex-col gap-4 pt-1">
        <label className="flex flex-col gap-1">
          <span className="px-1 text-xs font-medium text-muted">{m.programName()}</span>
          <input
            className={field}
            placeholder="Aeroflot Bonus"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className="flex flex-col gap-1">
            <span className="px-1 text-xs font-medium text-muted">{m.airline()}</span>
            <input
              className={`${field} font-mono`}
              autoCapitalize="characters"
              maxLength={2}
              placeholder="SU"
              value={airline}
              onChange={(e) => setAirline(e.target.value.toUpperCase())}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="px-1 text-xs font-medium text-muted">{m.claimWindow()}</span>
            <input
              className={field}
              inputMode="numeric"
              pattern="[0-9]*"
              value={days}
              onChange={(e) => setDays(e.target.value)}
            />
          </label>
        </div>
        <div className="flex flex-col gap-1">
          <span className="px-1 text-xs font-medium text-muted">{m.alliance()}</span>
          <Segmented
            value={alliance}
            options={ALLIANCES}
            label={(a) => a || m.allianceNone()}
            onChange={setAlliance}
            cols={2}
          />
        </div>
        <div className="flex flex-col gap-1">
          <span className="px-1 text-xs font-medium text-muted">{m.color()}</span>
          <div className="flex gap-3">
            {COLORS.map((c) => (
              <button
                key={c}
                type="button"
                aria-label={c}
                aria-pressed={color === c}
                onClick={() => setColor(c)}
                className={`size-9 rounded-full ${color === c ? "ring-2 ring-fg ring-offset-2 ring-offset-bg2" : ""}`}
                style={{ background: c }}
              />
            ))}
          </div>
        </div>
      </div>
    </Sheet>
  );
}
