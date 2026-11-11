"use client";

import useSWR from "swr";
import { useT } from "@/i18n";
import { fetchJson } from "@/lib/fetcher";

type Status = { exchange: string; name: string; open: boolean };

/** Which exchanges are in session. State is given in words as well as by colour. */
export function MarketStatus() {
  const t = useT();
  const { data } = useSWR<{ statuses: Status[] }>("/api/markets/status", fetchJson, { refreshInterval: 60_000 });

  return (
    <div className="relative flex min-h-8 items-center gap-3 overflow-x-auto border-b border-line bg-panel px-3 text-xs">
      <h2 className="shrink-0 font-semibold uppercase tracking-[0.12em] text-muted">{t("status.title")}</h2>
      <ul className="flex items-center gap-4">
        {(data?.statuses ?? []).map((status) => (
          <li key={status.exchange} className="flex shrink-0 items-center gap-1.5 whitespace-nowrap">
            <span aria-hidden="true" className={`h-1.5 w-1.5 rounded-full ${status.open ? "bg-up" : "bg-muted"}`} />
            <span>{status.name}</span>
            <span className={status.open ? "text-up" : "text-muted"}>{t(status.open ? "status.open" : "status.closed")}</span>
          </li>
        ))}
      </ul>
    </div>
  );
}
