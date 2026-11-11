"use client";

import { Suspense } from "react";
import { useT } from "@/i18n";
import { LivePanel } from "./LivePanel";
import { MapPanel } from "./MapPanel";
import { MarketTabs } from "./MarketTabs";
import { NewsPanel } from "./NewsPanel";
import { Panel } from "./Panel";
import { Watchlist } from "./Watchlist";

/** The globe, filling the screen under the header. */
export function MapSection() {
  const t = useT();
  return (
    <main className="p-3">
      <Panel title={t("map.title")} className="h-[calc(100dvh-9.5rem)] min-h-[32rem]">
        <MapPanel />
      </Panel>
    </main>
  );
}

/** Market headlines and the news of any country. */
export function NewsSection() {
  const t = useT();
  return (
    <main className="mx-auto max-w-5xl p-3">
      <Panel title={t("panel.news")}>
        <NewsPanel tall />
      </Panel>
    </main>
  );
}

/** Live TV from around the world and city webcams. */
export function LiveSection() {
  const t = useT();
  return (
    <main className="mx-auto max-w-6xl p-3">
      <Panel title={t("panel.live")}>
        <LivePanel large />
      </Panel>
    </main>
  );
}

/** Quotes by asset class beside the watchlist. */
export function MarketsSection() {
  const t = useT();
  return (
    <main className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 lg:grid-cols-[minmax(0,62fr)_minmax(0,38fr)]">
      <Panel title={t("panel.markets")}>
        <Suspense fallback={null}><MarketTabs /></Suspense>
      </Panel>
      <Panel title={t("panel.watchlist")}>
        <Watchlist />
      </Panel>
    </main>
  );
}
