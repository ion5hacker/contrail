import { db, type LoyaltyInsert, type LoyaltyRow, must } from "./db";

export type LoyaltyProgram = LoyaltyRow;
export type LoyaltyInput = Pick<
  LoyaltyInsert,
  "name" | "airline_iata" | "alliance" | "claim_window_days" | "color"
>;

export async function listLoyalty(): Promise<LoyaltyProgram[]> {
  return must(await db().from("loyalty_programs").select("*").order("name"));
}

export async function saveLoyalty(id: string | null, input: LoyaltyInput) {
  return id
    ? must(await db().from("loyalty_programs").update(input).eq("id", id).select().single())
    : must(await db().from("loyalty_programs").insert(input).select().single());
}

export async function deleteLoyalty(id: string) {
  must(await db().from("loyalty_programs").delete().eq("id", id));
}
