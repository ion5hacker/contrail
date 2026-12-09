// Экспорт: CSV рейсов, календарь .ics будущих рейсов, формат полного бэкапа JSON.
// Чистые функции без сети — данные приходят из src/data/backup.ts.
import type { Companion } from "../data/companions";
import type { Flight } from "../data/flights";
import type { LoyaltyProgram } from "../data/loyalty";
import { arrUtc, depUtc, flightCode, isUpcoming } from "./flights";

// ===== CSV =====
const CSV_COLUMNS = [
  "date",
  "dep_local",
  "arr_local",
  "from",
  "to",
  "flight",
  "operating_flight",
  "cabin",
  "fare_class",
  "seat",
  "aircraft",
  "status",
  "distance_km",
  "duration_min",
  "miles_status",
  "miles_amount",
  "loyalty_program",
  "companions",
  "notes",
] as const;

const cell = (v: unknown): string => {
  const s = v === null || v === undefined ? "" : String(v);
  return /[",\r\n;]/.test(s) || /^\s|\s$/.test(s) ? `"${s.replace(/"/g, '""')}"` : s;
};

/** CSV (RFC 4180, CRLF, BOM — чтобы Excel и Numbers открыли UTF-8 корректно). */
export function flightsCsv(
  flights: Flight[],
  companions: Companion[],
  programs: LoyaltyProgram[],
): string {
  const who = new Map(companions.map((c) => [c.id, c.name]));
  const prog = new Map(programs.map((p) => [p.id, p.name]));
  const rows = [...flights]
    .sort((a, b) => a.dep_local.localeCompare(b.dep_local))
    .map((f) => [
      f.dep_local.slice(0, 10),
      f.dep_local.slice(0, 16).replace("T", " "),
      f.arr_local?.slice(0, 16).replace("T", " ") ?? "",
      f.dep_iata,
      f.arr_iata,
      flightCode(f),
      f.operating_airline ? `${f.operating_airline}${f.operating_flight_no ?? ""}` : "",
      f.cabin,
      f.fare_class,
      f.seat,
      f.aircraft,
      f.status,
      f.distance_km,
      f.duration_min,
      f.miles_status,
      f.miles_amount,
      f.loyalty_program_id ? (prog.get(f.loyalty_program_id) ?? "") : "",
      f.companion_ids
        .map((id) => who.get(id) ?? "")
        .filter(Boolean)
        .join("; "),
      f.notes,
    ]);
  return `\uFEFF${[CSV_COLUMNS as readonly unknown[], ...rows].map((r) => r.map(cell).join(",")).join("\r\n")}\r\n`;
}

// ===== iCalendar =====
const icsDate = (ms: number) =>
  new Date(ms)
    .toISOString()
    .replace(/[-:]/g, "")
    .replace(/\.\d{3}/, "");

const icsText = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");

/** Строки длиннее 75 октетов переносятся (RFC 5545 §3.1). */
function fold(line: string): string {
  const out: string[] = [];
  let cur = "";
  let bytes = 0;
  for (const ch of line) {
    const b = new TextEncoder().encode(ch).length;
    if (bytes + b > (out.length ? 74 : 75)) {
      out.push(cur);
      cur = "";
      bytes = 0;
    }
    cur += ch;
    bytes += b;
  }
  out.push(cur);
  return out.join("\r\n ");
}

export type IcsLabels = {
  /** «Рейс SU 260: SVO → HND» */
  title: (f: Flight) => string;
  /** Описание: место, класс, PNR… */
  description: (f: Flight) => string;
  /** Город/аэропорт вылета для LOCATION */
  location: (f: Flight) => string;
};

/** Календарь будущих неотменённых рейсов (время в UTC — календарь сам переведёт). */
export function upcomingIcs(flights: Flight[], now: number, labels: IcsLabels): string {
  const stamp = icsDate(now);
  const events = flights
    .filter((f) => f.status !== "cancelled" && isUpcoming(f, now))
    .sort((a, b) => depUtc(a) - depUtc(b))
    .flatMap((f) => {
      const start = depUtc(f);
      let end = arrUtc(f);
      if (end <= start) end = start + (f.duration_min ?? 120) * 60000;
      return [
        "BEGIN:VEVENT",
        `UID:${f.id}@contrail`,
        `DTSTAMP:${stamp}`,
        `DTSTART:${icsDate(start)}`,
        `DTEND:${icsDate(end)}`,
        `SUMMARY:${icsText(labels.title(f))}`,
        `LOCATION:${icsText(labels.location(f))}`,
        `DESCRIPTION:${icsText(labels.description(f))}`,
        "BEGIN:VALARM",
        "ACTION:DISPLAY",
        "TRIGGER:-PT3H",
        `DESCRIPTION:${icsText(labels.title(f))}`,
        "END:VALARM",
        "END:VEVENT",
      ];
    });
  return `${[
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Contrail//Flight log//EN",
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    "X-WR-CALNAME:Contrail",
    ...events,
    "END:VCALENDAR",
  ]
    .map(fold)
    .join("\r\n")}\r\n`;
}

// ===== бэкап =====
export const BACKUP_VERSION = 1;

/** Строки таблиц как есть (без owner_id: при восстановлении он — текущий пользователь). */
export type Backup = {
  app: "contrail";
  version: number;
  exported_at: string;
  profile: Record<string, unknown> | null;
  loyalty_programs: Record<string, unknown>[];
  companions: Record<string, unknown>[];
  bookings: Record<string, unknown>[];
  flights: Record<string, unknown>[];
  flight_companions: { flight_id: string; companion_id: string }[];
};

export class BackupFormatError extends Error {}

const isObj = (x: unknown): x is Record<string, unknown> =>
  typeof x === "object" && x !== null && !Array.isArray(x);
const rows = (x: unknown): Record<string, unknown>[] => {
  if (x === undefined) return [];
  if (!Array.isArray(x) || !x.every(isObj)) throw new BackupFormatError("rows");
  return x;
};
const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** Разбор и проверка файла бэкапа; бросает BackupFormatError. */
export function parseBackup(text: string): Backup {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    throw new BackupFormatError("json");
  }
  if (!isObj(raw) || raw.app !== "contrail") throw new BackupFormatError("app");
  const version = Number(raw.version);
  if (!(version >= 1 && version <= BACKUP_VERSION)) throw new BackupFormatError("version");
  const b: Backup = {
    app: "contrail",
    version,
    exported_at: String(raw.exported_at ?? ""),
    profile: isObj(raw.profile) ? raw.profile : null,
    loyalty_programs: rows(raw.loyalty_programs),
    companions: rows(raw.companions),
    bookings: rows(raw.bookings),
    flights: rows(raw.flights),
    flight_companions: rows(raw.flight_companions).map((r) => ({
      flight_id: String(r.flight_id),
      companion_id: String(r.companion_id),
    })),
  };
  for (const list of [b.loyalty_programs, b.companions, b.bookings, b.flights])
    for (const r of list)
      if (typeof r.id !== "string" || !UUID.test(r.id)) throw new BackupFormatError("id");
  for (const f of b.flights)
    if (
      typeof f.dep_iata !== "string" ||
      typeof f.arr_iata !== "string" ||
      typeof f.dep_local !== "string" ||
      typeof f.marketing_airline !== "string" ||
      typeof f.marketing_flight_no !== "string"
    )
      throw new BackupFormatError("flight");
  return b;
}

/** Ключ дубля — как уникальный индекс flights_dedup_idx в БД. */
export const dedupKey = (f: {
  dep_local: unknown;
  marketing_airline: unknown;
  marketing_flight_no: unknown;
}) => `${String(f.dep_local).slice(0, 10)}|${f.marketing_airline}|${f.marketing_flight_no}`;

/** Имя файла: contrail-2026-12-09.json */
export const exportName = (ext: string, now = new Date()) =>
  `contrail-${now.toISOString().slice(0, 10)}.${ext}`;
