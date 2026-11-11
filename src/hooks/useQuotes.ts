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

/**
 * Quotes for a list of instruments, refreshed while the tab is visible.
 * This is the only place the client requests quotes.
 */
export function useQuotes(instruments: PublicInstrument[]) {
  const url = quotesUrl(instruments);
  const { data, error, isLoading } = useSWR<{ quotes: Quote[] }>(url, fetchJson, {
    refreshInterval: refreshMs(instruments),
    refreshWhenHidden: false,
    keepPreviousData: true,
  });
  const quotes = useMemo(() => new Map((data?.quotes ?? []).map((q) => [q.instrumentId, q])), [data]);
  return { quotes, isLoading: url !== null && isLoading, error: error as Error | undefined };
}
