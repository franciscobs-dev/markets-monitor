"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import type { KeyboardEvent } from "react";
import { useT } from "@/i18n";
import { useInstruments } from "@/hooks/useInstruments";
import { ASSET_CLASSES, type AssetClass } from "@/lib/market/types";
import { QuoteTable } from "./QuoteTable";

/** One tab per asset class. The selected tab lives in `?tab=`, so it survives reloads and can be linked. */
export function MarketTabs() {
  const t = useT();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const { instruments } = useInstruments();

  const requested = params.get("tab") as AssetClass | null;
  const active = requested && ASSET_CLASSES.includes(requested) ? requested : ASSET_CLASSES[0];

  const select = (assetClass: AssetClass) => {
    const next = new URLSearchParams(params);
    next.set("tab", assetClass);
    router.replace(`${pathname}?${next}`, { scroll: false });
  };

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    const step = event.key === "ArrowRight" ? 1 : event.key === "ArrowLeft" ? -1 : 0;
    if (step === 0) return;
    event.preventDefault();
    const index = (ASSET_CLASSES.indexOf(active) + step + ASSET_CLASSES.length) % ASSET_CLASSES.length;
    select(ASSET_CLASSES[index]);
    document.getElementById(`tab-${ASSET_CLASSES[index]}`)?.focus();
  };

  return (
    <div>
      <div role="tablist" aria-label={t("panel.markets")} onKeyDown={onKeyDown} className="relative flex gap-1 overflow-x-auto border-b border-line px-2">
        {ASSET_CLASSES.map((assetClass) => {
          const selected = assetClass === active;
          return (
            <button key={assetClass} type="button" role="tab" id={`tab-${assetClass}`} aria-selected={selected}
              aria-controls="market-tabpanel" tabIndex={selected ? 0 : -1} onClick={() => select(assetClass)}
              className={`-mb-px whitespace-nowrap border-b-2 px-3 py-2 ${selected ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}>
              {t(`tab.${assetClass}`)}
            </button>
          );
        })}
      </div>
      <div role="tabpanel" id="market-tabpanel" aria-labelledby={`tab-${active}`} tabIndex={0} className="max-h-[30rem] overflow-y-auto">
        <QuoteTable instruments={instruments.filter((i) => i.assetClass === active)} />
      </div>
    </div>
  );
}
