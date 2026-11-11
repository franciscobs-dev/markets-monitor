"use client";

import useSWR from "swr";
import type { FeedItem } from "@/lib/api/feed";
import { fetchJson } from "@/lib/fetcher";

type FeedResponse = { items: FeedItem[]; fetchedAt: string; stale: boolean };

export type FeedQuery = { country: string; mode: "local" | "about" } | { conflict: string } | { cable: string };

const REFRESH_MS = 10 * 60_000;

/** Headlines for one country or one war; nothing is requested while `query` is null. */
export function useFeed(query: FeedQuery | null) {
  const key = !query
    ? null
    : "conflict" in query
      ? `/api/news/feed?conflict=${encodeURIComponent(query.conflict)}`
      : "cable" in query
        ? `/api/news/feed?cable=${encodeURIComponent(query.cable)}`
        : `/api/news/feed?country=${encodeURIComponent(query.country)}&mode=${query.mode}`;
  const { data, error, isLoading } = useSWR<FeedResponse>(key, fetchJson, {
    refreshInterval: REFRESH_MS,
    refreshWhenHidden: false,
    revalidateOnFocus: false,
    keepPreviousData: false,
  });
  return { items: data?.items, stale: data?.stale ?? false, isLoading, error: error as Error | undefined };
}
