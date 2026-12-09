// Профиль → «Данные»: бэкап JSON, CSV рейсов, .ics будущих рейсов, восстановление.
// Два шага (подготовить → «Поделиться»/«Сохранить»): iOS даёт navigator.share только
// прямо в жесте, а подготовка (запрос к серверу, ленивый модуль) этот жест «съедает».
import { CalendarPlus, Download, FileJson, FileSpreadsheet, Share2, Upload } from "lucide-react";
import { useRef, useState } from "react";
import type { Companion } from "../data/companions";
import type { Flight } from "../data/flights";
import type { LoyaltyProgram } from "../data/loyalty";
import { isOnline, OfflineError } from "../data/offline";
import { qc } from "../data/queries";
import { flightCode, isUpcoming } from "../lib/flights";
import { formatDate, getLocale, m } from "../lib/i18n";
import { type Airport, airportLabel, type Index } from "../lib/reference";
import { toast } from "../lib/store";
import { cabinLabel } from "./BoardingPass";

type Kind = "json" | "csv" | "ics";
type Ready = { kind: Kind; file: File };

const row =
  "flex w-full items-center gap-3 rounded-2xl px-1 py-3 text-left text-base active:bg-surface2 disabled:opacity-50";

const MIME: Record<Kind, string> = {
  json: "application/json",
  csv: "text/csv",
  ics: "text/calendar",
};

async function build(kind: Kind): Promise<File | null> {
  const fmt = await import("../lib/exportFormats");
  const flights = qc.getQueryData<Flight[]>(["flights"]) ?? [];
  let text: string;
  if (kind === "json") {
    if (!isOnline()) throw new OfflineError();
    const { fetchBackup } = await import("../data/backup");
    text = JSON.stringify(await fetchBackup(), null, 1);
  } else if (kind === "csv") {
    text = fmt.flightsCsv(
      flights,
      qc.getQueryData<Companion[]>(["companions"]) ?? [],
      qc.getQueryData<LoyaltyProgram[]>(["loyalty"]) ?? [],
    );
  } else {
    const airports = qc.getQueryData<Index<Airport>>(["ref", "airports"]);
    const locale = getLocale();
    const place = (code: string) => {
      const a = airports?.get(code);
      return a ? `${airportLabel(a, locale).city} (${code})` : code;
    };
    const now = Date.now();
    if (!flights.some((f) => f.status !== "cancelled" && isUpcoming(f, now))) {
      toast(m.icsNone(), "info");
      return null;
    }
    text = fmt.upcomingIcs(flights, now, {
      title: (f) => m.icsTitle({ flight: flightCode(f), from: f.dep_iata, to: f.arr_iata }),
      location: (f) => place(f.dep_iata),
      description: (f) =>
        [
          `${place(f.dep_iata)} → ${place(f.arr_iata)}`,
          cabinLabel(f.cabin),
          f.seat ? `${m.seat()}: ${f.seat}` : "",
          f.notes ?? "",
        ]
          .filter(Boolean)
          .join("\n"),
    });
  }
  return new File([text], fmt.exportName(kind), { type: MIME[kind] });
}

export function DataSection() {
  const [busy, setBusy] = useState<Kind | "restore" | null>(null);
  const [ready, setReady] = useState<Ready | null>(null);
  const input = useRef<HTMLInputElement>(null);

  const prepare = async (kind: Kind) => {
    setReady(null);
    setBusy(kind);
    try {
      const file = await build(kind);
      if (file) setReady({ kind, file });
    } catch (e) {
      toast(e instanceof OfflineError ? m.errOffline() : m.exportFailed());
    } finally {
      setBusy(null);
    }
  };

  const canShare = !!ready && !!navigator.canShare?.({ files: [ready.file] });
  const share = async () => {
    if (!ready) return;
    try {
      await navigator.share({ files: [ready.file], title: "Contrail" });
      setReady(null);
    } catch (e) {
      if ((e as Error).name !== "AbortError") save();
    }
  };
  const save = () => {
    if (!ready) return;
    const url = URL.createObjectURL(ready.file);
    const a = document.createElement("a");
    a.href = url;
    a.download = ready.file.name;
    a.click();
    setTimeout(() => URL.revokeObjectURL(url), 60_000);
    setReady(null);
  };

  const restore = async (file: File) => {
    if (!isOnline()) return toast(m.errOffline());
    setBusy("restore");
    try {
      const fmt = await import("../lib/exportFormats");
      let b: import("../lib/exportFormats").Backup;
      try {
        b = fmt.parseBackup(await file.text());
      } catch {
        return toast(m.restoreBadFile());
      }
      const date = b.exported_at ? formatDate(b.exported_at, { dateStyle: "medium" }) : "—";
      if (!window.confirm(m.restoreConfirm({ count: b.flights.length, date }))) return;
      const { restoreBackup } = await import("../data/backup");
      const r = await restoreBackup(b);
      for (const k of ["flights", "companions", "loyalty"])
        await qc.invalidateQueries({ queryKey: [k] });
      toast(m.restoreDone({ added: r.flights, skipped: r.skipped }), "info");
    } catch (e) {
      toast(e instanceof OfflineError ? m.errOffline() : m.errSave());
    } finally {
      setBusy(null);
    }
  };

  const item = (kind: Kind, Icon: typeof FileJson, label: string) => (
    <button type="button" className={row} disabled={busy !== null} onClick={() => prepare(kind)}>
      <Icon size={20} className="shrink-0 text-accent" aria-hidden />
      <span className="flex-1">{busy === kind ? m.preparing() : label}</span>
    </button>
  );

  return (
    <section className="glass mb-4 rounded-card p-4">
      <h2 className="mb-1 text-sm font-medium text-muted">{m.dataSection()}</h2>
      {item("json", FileJson, m.exportBackup())}
      {item("csv", FileSpreadsheet, m.exportCsv())}
      {item("ics", CalendarPlus, m.exportIcs())}
      <button
        type="button"
        className={row}
        disabled={busy !== null}
        onClick={() => input.current?.click()}
      >
        <Upload size={20} className="shrink-0 text-accent" aria-hidden />
        <span className="flex-1">{busy === "restore" ? m.preparing() : m.restoreBackup()}</span>
      </button>
      <input
        ref={input}
        type="file"
        accept="application/json,.json"
        className="hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          e.target.value = "";
          if (f) void restore(f);
        }}
      />
      {ready && (
        <div className="mt-2 rounded-2xl border border-line bg-surface2 p-3" role="status">
          <p className="mb-2 truncate text-sm">
            {m.fileReady()} · <span className="font-mono">{ready.file.name}</span>
          </p>
          <div className="flex gap-2">
            {canShare && (
              <button
                type="button"
                onClick={share}
                className="flex flex-1 items-center justify-center gap-2 rounded-pill bg-linear-to-r from-accent to-accent2 px-4 py-2.5 font-semibold text-on-accent"
              >
                <Share2 size={18} aria-hidden /> {m.share()}
              </button>
            )}
            <button
              type="button"
              onClick={save}
              className={`flex flex-1 items-center justify-center gap-2 rounded-pill px-4 py-2.5 font-semibold ${canShare ? "border border-line" : "bg-linear-to-r from-accent to-accent2 text-on-accent"}`}
            >
              <Download size={18} aria-hidden /> {m.save()}
            </button>
          </div>
        </div>
      )}
      <p className="mt-2 text-xs leading-relaxed text-muted">{m.dataHint()}</p>
    </section>
  );
}
