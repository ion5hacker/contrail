import { db, type FlightInsert, type FlightRow, must } from "./db";

export type Flight = FlightRow & { companion_ids: string[] };
/** Поля, которые заполняет форма (owner_id/id/timestamps — сервер). */
export type FlightInput = Omit<FlightInsert, "id" | "owner_id" | "created_at" | "updated_at">;

const SELECT = "*, flight_companions(companion_id)";
type Joined = FlightRow & { flight_companions: { companion_id: string }[] };
const flat = ({ flight_companions, ...f }: Joined): Flight => ({
  ...f,
  companion_ids: flight_companions.map((c) => c.companion_id),
});

export async function listFlights(): Promise<Flight[]> {
  const rows = must(
    await db().from("flights").select(SELECT).order("dep_local", { ascending: false }),
  ) as unknown as Joined[];
  return rows.map(flat);
}

async function setCompanions(flightId: string, ids: string[]) {
  must(await db().from("flight_companions").delete().eq("flight_id", flightId));
  if (ids.length)
    must(
      await db()
        .from("flight_companions")
        .insert(ids.map((companion_id) => ({ flight_id: flightId, companion_id }))),
    );
}

export async function createFlight(input: FlightInput, companionIds: string[]): Promise<Flight> {
  const row = must(await db().from("flights").insert(input).select().single());
  await setCompanions(row.id, companionIds);
  return { ...row, companion_ids: companionIds };
}

export async function updateFlight(
  id: string,
  input: FlightInput,
  companionIds: string[],
): Promise<Flight> {
  const row = must(await db().from("flights").update(input).eq("id", id).select().single());
  await setCompanions(id, companionIds);
  return { ...row, companion_ids: companionIds };
}

/** Быстрая смена статуса миль (и, при начислении, суммы). */
export type MilesPatch = Pick<FlightRow, "miles_status"> & Partial<Pick<FlightRow, "miles_amount">>;

export async function setFlightMiles(id: string, patch: MilesPatch): Promise<void> {
  must(await db().from("flights").update(patch).eq("id", id));
}

export async function deleteFlight(id: string): Promise<void> {
  must(await db().from("flights").delete().eq("id", id));
}

/** Подписанная ссылка на исходный PDF билета (10 минут) или null. */
export async function ticketUrl(bookingId: string | null): Promise<string | null> {
  if (!bookingId) return null;
  const b = must(
    await db().from("bookings").select("documents(storage_path)").eq("id", bookingId).maybeSingle(),
  ) as { documents: { storage_path: string } | null } | null;
  const path = b?.documents?.storage_path;
  if (!path) return null;
  const { data } = await (await db().storage()).from("tickets").createSignedUrl(path, 600);
  return data?.signedUrl ?? null;
}
