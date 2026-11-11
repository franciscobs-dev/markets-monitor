import { headers } from "next/headers";
import type { Locale } from "./format";
import { createServerClient } from "./supabase/server";

export type Theme = "dark" | "light";
export type Preferences = { locale: Locale; theme: Theme; user: { id: string; email?: string } | null };

/** Language from the Accept-Language header: English only when it ranks before Portuguese. */
export function localeFromHeader(acceptLanguage: string | null): Locale {
  for (const part of (acceptLanguage ?? "").split(",")) {
    const tag = part.trim().slice(0, 2).toLowerCase();
    if (tag === "pt") return "pt";
    if (tag === "en") return "en";
  }
  return "pt";
}

/** The signed-in user's saved language and theme, or defaults for a visitor. */
export async function getPreferences(): Promise<Preferences> {
  const supabase = await createServerClient();
  const { data } = await supabase.auth.getUser();
  const fallback: Locale = localeFromHeader((await headers()).get("accept-language"));
  if (!data.user) return { locale: fallback, theme: "dark", user: null };

  const profile = await supabase.from("profiles").select("locale, theme").eq("id", data.user.id).maybeSingle();
  return {
    locale: (profile.data?.locale as Locale | undefined) ?? fallback,
    theme: (profile.data?.theme as Theme | undefined) ?? "dark",
    user: { id: data.user.id, email: data.user.email },
  };
}
