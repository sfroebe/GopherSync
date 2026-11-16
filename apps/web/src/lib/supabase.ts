import { createClient } from "@supabase/supabase-js";
import type { Database } from "./database.types";
const url = import.meta.env.VITE_SUPABASE_URL as string | undefined;
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY as string | undefined;
export const configurationError =
  Boolean(url) !== Boolean(key)
    ? "Set both Supabase environment variables, or remove both to use the local demo."
    : url && !/^https?:\/\//.test(url)
      ? "VITE_SUPABASE_URL must be an HTTP(S) URL."
      : null;
export const supabase =
  url && key && !configurationError
    ? createClient<Database>(url, key, {
        auth: {
          persistSession: true,
          autoRefreshToken: true,
          detectSessionInUrl: true,
          flowType: "pkce",
        },
      })
    : null;
export function requireSupabase() {
  if (!supabase)
    throw new Error(
      configurationError ?? "Configure Supabase to use real accounts.",
    );
  return supabase;
}
