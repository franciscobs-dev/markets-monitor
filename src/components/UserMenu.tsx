"use client";

import Link from "next/link";
import { useT } from "@/i18n";
import { createBrowserClient } from "@/lib/supabase/client";

/** Account menu: the signed-in email, settings, and sign out. */
export function UserMenu({ email }: { email: string }) {
  const t = useT();

  async function signOut() {
    await createBrowserClient().auth.signOut();
    // A full navigation drops every cached response of the previous user.
    // eslint-disable-next-line @next/next/no-location-assign-relative-destination -- a full reload is intended
    window.location.assign("/login");
  }

  const item = "block w-full rounded px-3 py-2 text-left hover:bg-panel-2";
  return (
    <details className="relative shrink-0">
      <summary aria-label={t("nav.account")}
        className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-full border border-line bg-panel-2 font-medium uppercase [&::-webkit-details-marker]:hidden">
        {email.slice(0, 1) || "?"}
      </summary>
      <div className="absolute right-0 top-full z-30 mt-1 w-56 rounded-md border border-line bg-panel p-1 shadow-lg">
        <p className="truncate px-3 py-2 text-xs text-muted">{email}</p>
        <Link href="/definicoes" className={item}>{t("nav.settings")}</Link>
        <button type="button" onClick={signOut} className={item}>{t("nav.signOut")}</button>
      </div>
    </details>
  );
}
