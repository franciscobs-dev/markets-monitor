"use client";

import { useMemo } from "react";
import useSWR from "swr";
import type { PublicInstrument } from "@/lib/api/handlers";
import { fetchJson } from "@/lib/fetcher";
import { PROVIDER_CONFIG, PROVIDER_FOR_CLASS } from "@/lib/market/config";
import type { Quote } from "@/lib/market/types";

const MIN_REFRESH_MS = 30_000;

/** The request URL for a set of instruments: ids sorted and without repeats, so equal sets share a cache entry. */
export function quotesUrl(instruments: Pick<PublicInstrument, "id">[]): string | null {
  const ids = [...new Set(instruments.map((i) => i.id))].sort();
  return ids.length === 0 ? null : `/api/quotes?ids=${ids.join(",")}`;
}

/** Polling interval: the shortest cache lifetime among the instruments' sources, at least 30 s. */
export function refreshMs(instruments: Pick<PublicInstrument, "assetClass">[]): number {
  const ttls = instruments.map((i) => PROVIDER_CONFIG[PROVIDER_FOR_CLASS[i.assetClass]].ttlSeconds * 1000);
  return Math.max(MIN_REFRESH_MS, ttls.length ? Math.min(...ttls) : 0);
}

/** While something is missing or out of date, ask again this often. */
const CATCH_UP_MS = 60_000;

/**
 * When to ask again. The server refreshes only a few symbols per minute on
 * some sources, so a response with missing or out-of-date quotes is followed
 * up quickly; a complete, current one waits for the normal interval.
 */
export function nextRefreshMs(instruments: Pick<PublicInstrument, "id" | "assetClass">[], quotes: Quote[] | undefined): number {
  const normal = refreshMs(instruments);
  if (instruments.length === 0) return normal;
  const current = new Set((quotes ?? []).filter((q) => !q.stale).map((q) => q.instrumentId));
  return instruments.every((i) => current.has(i.id)) ? normal : Math.min(normal, CATCH_UP_MS);
}

/**
 * Quotes for a list of instruments, refreshed while the tab is visible.
 * This is the only place the client requests quotes.
 */
export function useQuotes(instruments: PublicInstrument[]) {
  const url = quotesUrl(instruments);
  const { data, error, isLoading, mutate } = useSWR<{ quotes: Quote[] }>(url, fetchJson, {
    refreshInterval: (latest) => nextRefreshMs(instruments, latest?.quotes),
    refreshWhenHidden: false,
    keepPreviousData: true,
  });
  // If the last request failed, what is on screen is no longer known to be current.
  const failed = Boolean(error);
  const quotes = useMemo(
    () => new Map((data?.quotes ?? []).map((q) => [q.instrumentId, failed ? { ...q, stale: true } : q])),
    [data, failed],
  );
  const refresh = async () => {
    await mutate().catch(() => {});
  };
  return { quotes, isLoading: url !== null && isLoading, error: error as Error | undefined, refresh };
}
