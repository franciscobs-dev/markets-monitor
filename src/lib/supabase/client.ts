import { createBrowserClient as createSsrBrowserClient } from "@supabase/ssr";

/** Supabase client for the browser. Uses the anon key; access is limited by RLS. */
export function createBrowserClient() {
  return createSsrBrowserClient(
    process.env.NEXT_PUBLIC_SUPABASE_URL!,
    process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
  );
}
