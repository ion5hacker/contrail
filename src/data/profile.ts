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
  // id — из локальной сессии (без сетевого getUser); ошибка сети — исключение,
  // чтобы не затереть сохранённый офлайн-кеш профиля значением null.
  const { data: s } = await supabase.auth.getSession();
  const uid = s.session?.user.id;
  if (!uid) return null;
  const { data, error } = await supabase.from("profiles").select("*").eq("id", uid).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function updateProfile(patch: ProfilePatch): Promise<boolean> {
  if (!supabase) return false;
  const { data: u } = await supabase.auth.getUser();
  if (!u.user) return false;
  const { error } = await supabase.from("profiles").update(patch).eq("id", u.user.id);
  return !error;
}
