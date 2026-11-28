import { createClient, type SupabaseClient } from "@supabase/supabase-js";

export function isSupabaseConfigured(): boolean {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  return Boolean(
    url &&
      anonKey &&
      serviceKey &&
      /^https?:\/\//i.test(url) &&
      !url.includes("your-project-id") &&
      !anonKey.includes("your-supabase-anon-key") &&
      !serviceKey.includes("your-supabase-service-role-key")
  );
}

export function createSupabaseServerClient(useServiceRole = false): SupabaseClient | null {
  if (!isSupabaseConfigured()) return null;
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL!;
  const serviceKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!;

  const key =
    useServiceRole && serviceKey && !serviceKey.includes("your-supabase-service-role-key")
      ? serviceKey
      : anonKey;

  return createClient(url, key, {
    auth: {
      persistSession: false,
      autoRefreshToken: false,
    },
  });
}
