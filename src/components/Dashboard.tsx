"use client";

import { Suspense } from "react";
import { useT } from "@/i18n";
import { LivePanel } from "./LivePanel";
import { MapPanel } from "./MapPanel";
import { MarketTabs } from "./MarketTabs";
import { NewsPanel } from "./NewsPanel";
import { Panel } from "./Panel";
import { Watchlist } from "./Watchlist";

/**
 * The five fixed zones. From 1024 px: map (55%) beside markets and watchlist
 * (45%), then news beside live video. Below that the zones stack: markets,
 * news, watchlist, map, live video.
 */
export function Dashboard() {
  const t = useT();
  return (
    <main className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 lg:grid-cols-[minmax(0,55fr)_minmax(0,45fr)]">
      <Panel title={t("map.title")} className="order-4 h-[26rem] lg:order-none lg:row-span-2 lg:h-auto lg:min-h-[34rem]">
        <MapPanel />
      </Panel>
      <Panel title={t("panel.markets")} className="order-1 lg:order-none">
        {/* MarketTabs reads the URL's query string, which needs a Suspense boundary. */}
        <Suspense fallback={null}><MarketTabs /></Suspense>
      </Panel>
      <Panel title={t("panel.watchlist")} className="order-3 lg:order-none">
        <Watchlist />
      </Panel>
      <Panel title={t("panel.news")} className="order-2 lg:order-none">
        <NewsPanel />
      </Panel>
      <Panel title={t("panel.live")} className="order-5 lg:order-none">
        <LivePanel />
      </Panel>
    </main>
  );
}
