"use client";

import useSWR from "swr";
import type { NewsView, SourceStatus } from "@/lib/api/news";
import { fetchJson } from "@/lib/fetcher";
import type { AssetClass } from "@/lib/market/types";
import type { Region } from "@/lib/news/types";

export type NewsQuery = { view: "latest" | "hot"; region?: Region; assetClass?: AssetClass; instrument?: string; limit: number };

const REFRESH_MS = 60_000;

export function newsUrl(q: NewsQuery): string {
  const params = new URLSearchParams({ view: q.view });
  if (q.region) params.set("region", q.region);
  if (q.assetClass) params.set("class", q.assetClass);
  if (q.instrument) params.set("instrument", q.instrument);
  params.set("limit", String(q.limit));
  return `/api/news?${params}`;
}

/** Headlines for a query, refreshed every minute while the tab is visible. */
export function useNews(query: NewsQuery) {
  const { data, error, isLoading } = useSWR<{ items: NewsView[]; sources: SourceStatus[] }>(newsUrl(query), fetchJson, {
    refreshInterval: REFRESH_MS,
    refreshWhenHidden: false,
    keepPreviousData: true,
  });
  return { items: data?.items, sources: data?.sources ?? [], isLoading, error: error as Error | undefined };
}
