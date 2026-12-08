import { type CompanionRow, db, must } from "./db";

export type Companion = CompanionRow;

export const normalizeName = (s: string) =>
  s.normalize("NFKC").trim().replace(/\s+/g, " ").toLowerCase();

export async function listCompanions(): Promise<Companion[]> {
  return must(await db().from("companions").select("*").order("name"));
}

export async function createCompanion(name: string): Promise<Companion> {
  const n = name.trim().replace(/\s+/g, " ");
  return must(
    await db()
      .from("companions")
      .insert({ name: n, name_normalized: normalizeName(n) })
      .select()
      .single(),
  );
}

export async function updateCompanion(id: string, name: string, note: string | null) {
  const n = name.trim().replace(/\s+/g, " ");
  return must(
    await db()
      .from("companions")
      .update({ name: n, name_normalized: normalizeName(n), note })
      .eq("id", id)
      .select()
      .single(),
  );
}

export async function deleteCompanion(id: string) {
  must(await db().from("companions").delete().eq("id", id));
}
