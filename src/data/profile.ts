import type { Database } from "./database.types";
import { supabase } from "./supabase";

export type Profile = Database["public"]["Tables"]["profiles"]["Row"];
export type ProfilePatch = Partial<
  Pick<
    Profile,
    "locale" | "home_airport" | "distance_unit" | "passport_name_latin" | "ai_parsing_enabled"
  >
>;

export async function fetchProfile(): Promise<Profile | null> {
  if (!supabase) return null;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return null;
  const { data } = await supabase.from("profiles").select("*").eq("id", u.user.id).maybeSingle();
  return data;
}

export async function updateProfile(patch: ProfilePatch): Promise<boolean> {
  if (!supabase) return false;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return false;
  const { error } = await supabase.from("profiles").update(patch).eq("id", u.user.id);
  return !error;
}
