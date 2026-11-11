"use client";

import { useRouter } from "next/navigation";
import { useT } from "@/i18n";
import { InstrumentSearch } from "./InstrumentSearch";

/** Global search: choosing a result opens that instrument's page. */
export function HeaderSearch() {
  const t = useT();
  const router = useRouter();
  return (
    <InstrumentSearch label={t("search.label")} placeholder={t("search.placeholder")}
      onSelect={(instrument) => router.push(`/ativo/${instrument.id}`)} className="w-full max-w-md" />
  );
}
