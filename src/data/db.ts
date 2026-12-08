import type { Database } from "./database.types";
import { supabase } from "./supabase";

type T = Database["public"]["Tables"];
export type FlightRow = T["flights"]["Row"];
export type FlightInsert = T["flights"]["Insert"];
export type CompanionRow = T["companions"]["Row"];
export type LoyaltyRow = T["loyalty_programs"]["Row"];
export type LoyaltyInsert = T["loyalty_programs"]["Insert"];

export class DbError extends Error {
  constructor(
    message: string,
    public code?: string,
  ) {
    super(message);
  }
}

export function db() {
  if (!supabase) throw new DbError("not configured");
  return supabase;
}

/** Бросает DbError при ошибке Supabase, иначе возвращает data. */
export function must<D>(r: {
  data: D;
  error: { message: string; code?: string } | null;
}): NonNullable<D> {
  if (r.error) throw new DbError(r.error.message, r.error.code);
  return r.data as NonNullable<D>;
}
