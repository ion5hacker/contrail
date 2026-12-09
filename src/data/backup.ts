// Полный бэкап JSON: выгрузка всех таблиц пользователя и восстановление «дописыванием».
// Восстановление ничего не удаляет и не перезаписывает: существующие записи (по id или,
// для рейсов, по дате+рейсу) пропускаются — повторный импорт того же файла безопасен.
// PDF билетов в бэкап не входят (только данные), связь брони с документом обнуляется.
import { BACKUP_VERSION, type Backup, dedupKey } from "../lib/exportFormats";
import { db, must } from "./db";

type Row = Record<string, unknown>;
const strip = ({ owner_id: _o, ...r }: Row): Row => r;

export async function fetchBackup(now = new Date()): Promise<Backup> {
  const d = db();
  const { data: s } = await d.auth.getSession();
  const uid = s.session?.user.id;
  const [profile, loyalty, companions, bookings, flights, links] = await Promise.all([
    uid ? d.from("profiles").select("*").eq("id", uid).maybeSingle() : { data: null, error: null },
    d.from("loyalty_programs").select("*").order("created_at"),
    d.from("companions").select("*").order("created_at"),
    d.from("bookings").select("*").order("created_at"),
    d.from("flights").select("*").order("dep_local"),
    d.from("flight_companions").select("flight_id, companion_id"),
  ]);
  const p = must(profile) as Row | null;
  return {
    app: "contrail",
    version: BACKUP_VERSION,
    exported_at: now.toISOString(),
    profile: p
      ? {
          display_name: p.display_name,
          passport_name_latin: p.passport_name_latin,
          locale: p.locale,
          home_airport: p.home_airport,
          distance_unit: p.distance_unit,
          ai_parsing_enabled: p.ai_parsing_enabled,
        }
      : null,
    loyalty_programs: (must(loyalty) as Row[]).map(strip),
    companions: (must(companions) as Row[]).map(strip),
    bookings: (must(bookings) as Row[]).map((b) => ({ ...strip(b), document_id: null })),
    flights: (must(flights) as Row[]).map(strip),
    flight_companions: must(links),
  };
}

export type RestoreResult = {
  flights: number;
  skipped: number;
  companions: number;
  programs: number;
};

const ids = async (table: "loyalty_programs" | "companions" | "bookings") =>
  new Set((must(await db().from(table).select("id")) as { id: string }[]).map((r) => r.id));

/** Дописывает бэкап в журнал текущего пользователя. */
export async function restoreBackup(b: Backup): Promise<RestoreResult> {
  const d = db();
  const [haveProg, haveComp, haveBook] = await Promise.all([
    ids("loyalty_programs"),
    ids("companions"),
    ids("bookings"),
  ]);
  const existing = must(
    await d.from("flights").select("id, dep_local, marketing_airline, marketing_flight_no"),
  ) as { id: string; dep_local: string; marketing_airline: string; marketing_flight_no: string }[];
  const haveFlight = new Set(existing.map((f) => f.id));
  const haveKey = new Set(existing.map(dedupKey));

  const progs = b.loyalty_programs.filter((r) => !haveProg.has(r.id as string)).map(strip);
  const comps = b.companions.filter((r) => !haveComp.has(r.id as string)).map(strip);
  const books = b.bookings
    .filter((r) => !haveBook.has(r.id as string))
    .map((r): Row => ({ ...strip(r), document_id: null }));
  if (progs.length) must(await d.from("loyalty_programs").insert(progs as never));
  if (comps.length) must(await d.from("companions").insert(comps as never));
  if (books.length) must(await d.from("bookings").insert(books as never));

  const progIds = new Set([...haveProg, ...progs.map((r) => r.id as string)]);
  const compIds = new Set([...haveComp, ...comps.map((r) => r.id as string)]);
  const bookIds = new Set([...haveBook, ...books.map((r) => r.id as string)]);
  const seen = new Set<string>();
  const flights = b.flights
    .filter((f) => {
      const k = dedupKey(f as Parameters<typeof dedupKey>[0]);
      if (haveFlight.has(f.id as string) || haveKey.has(k) || seen.has(k)) return false;
      seen.add(k);
      return true;
    })
    .map(
      (f): Row => ({
        ...strip(f),
        loyalty_program_id: progIds.has(f.loyalty_program_id as string)
          ? f.loyalty_program_id
          : null,
        booking_id: bookIds.has(f.booking_id as string) ? f.booking_id : null,
      }),
    );
  // Пачками: длинный журнал не упрётся в размер запроса.
  for (let i = 0; i < flights.length; i += 200)
    must(await d.from("flights").insert(flights.slice(i, i + 200) as never));

  const newFlights = new Set(flights.map((f) => f.id as string));
  const links = b.flight_companions.filter(
    (l) => newFlights.has(l.flight_id) && compIds.has(l.companion_id),
  );
  for (let i = 0; i < links.length; i += 500)
    must(await d.from("flight_companions").insert(links.slice(i, i + 500)));

  return {
    flights: flights.length,
    skipped: b.flights.length - flights.length,
    companions: comps.length,
    programs: progs.length,
  };
}
