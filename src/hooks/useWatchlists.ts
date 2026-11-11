"use client";

import useSWR from "swr";
import { listItems, listWatchlists } from "@/lib/watchlists";

export const WATCHLISTS_KEY = "watchlists";
export const itemsKey = (watchlistId: string) => ["watchlist-items", watchlistId] as const;

export function useWatchlists() {
  return useSWR(WATCHLISTS_KEY, listWatchlists, { revalidateOnFocus: false });
}

export function useWatchlistItems(watchlistId: string | null) {
  return useSWR(watchlistId ? itemsKey(watchlistId) : null, ([, id]) => listItems(id), { revalidateOnFocus: false });
}
