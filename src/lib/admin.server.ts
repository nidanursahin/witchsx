import type { SupabaseClient } from "@supabase/supabase-js";

import { apiError } from "@/lib/api-route";
import type { Database } from "@/integrations/supabase/types";

type Db = SupabaseClient<Database>;

/** Stops every caller but the owner; the tables' own rules refuse them as well. */
export async function requireAdmin(supabase: Db, userId: string): Promise<void> {
  const { data, error } = await supabase.rpc("has_role", { _user_id: userId, _role: "admin" });
  if (error) throw error;
  if (data !== true) throw apiError(403, "Bu işlem yalnızca yönetici hesabına açık.");
}

/** Full names of the given members, by id. */
export async function memberNames(supabase: Db, ids: string[]): Promise<Map<string, string>> {
  const names = new Map<string, string>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return names;
  const { data, error } = await supabase.from("profiles").select("id, first_name, last_name").in("id", unique);
  if (error) throw error;
  for (const row of data) names.set(row.id, `${row.first_name ?? ""} ${row.last_name ?? ""}`.trim() || "İsimsiz üye");
  return names;
}
