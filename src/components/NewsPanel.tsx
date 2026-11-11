"use client";

import { useT } from "@/i18n";

/** Reserved for the news feed of phase 2. Requests no data. */
export function NewsPanel() {
  const t = useT();
  return (
    <div className="px-3 py-6">
      <p className="font-medium">{t("news.soon")}</p>
      <p className="mt-1 text-muted">{t("news.soonDetail")}</p>
    </div>
  );
}
