"use client";

import Link from "next/link";
import { Suspense } from "react";
import { useT } from "@/i18n";
import { LivePanel } from "./LivePanel";
import { MapPanel } from "./MapPanel";
import { MarketTabs } from "./MarketTabs";
import { NewsPanel } from "./NewsPanel";
import { Panel } from "./Panel";
import { Watchlist } from "./Watchlist";

function More({ href }: { href: string }) {
  const t = useT();
  return <Link href={href} className="text-xs text-accent hover:underline">{t("nav.open")} →</Link>;
}

/**
 * The overview: one glance at everything, each zone linking to its own
 * section. From 1024 px: globe (55%) beside markets and watchlist, then news
 * beside live video. Below that the zones stack: markets, news, watchlist,
 * globe, live video.
 */
export function Dashboard() {
  const t = useT();
  return (
    <main className="grid grid-cols-[minmax(0,1fr)] gap-3 p-3 lg:grid-cols-[minmax(0,55fr)_minmax(0,45fr)]">
      <Panel title={t("map.title")} actions={<More href="/mapa" />} className="order-4 h-[28rem] lg:order-none lg:row-span-2 lg:h-auto lg:min-h-[36rem]">
        <MapPanel compact />
      </Panel>
      <Panel title={t("panel.markets")} actions={<More href="/mercados" />} className="order-1 lg:order-none">
        {/* MarketTabs reads the URL's query string, which needs a Suspense boundary. */}
        <Suspense fallback={null}><MarketTabs /></Suspense>
      </Panel>
      <Panel title={t("panel.watchlist")} className="order-3 lg:order-none">
        <Watchlist />
      </Panel>
      <Panel title={t("panel.news")} actions={<More href="/noticias" />} className="order-2 lg:order-none">
        <NewsPanel />
      </Panel>
      <Panel title={t("panel.live")} actions={<More href="/ao-vivo" />} className="order-5 lg:order-none">
        <LivePanel />
      </Panel>
    </main>
  );
}
