"use client";

import useSWR from "swr";
import { fetchJson } from "@/lib/fetcher";
import type { GeoEvent, LiveLayer, TimeRange } from "@/lib/geo/types";

type GeoResponse = { events: GeoEvent[]; fetchedAt: string; stale: boolean };

const REFRESH_MS = 5 * 60_000;

/** Points of one live layer; nothing is requested while the layer is off. */
export function useGeoEvents(layer: LiveLayer, range: TimeRange, enabled: boolean) {
  const { data, error, isLoading } = useSWR<GeoResponse>(enabled ? `/api/geo?layer=${layer}&range=${range}` : null, fetchJson, {
    refreshInterval: REFRESH_MS,
    refreshWhenHidden: false,
    revalidateOnFocus: false,
    keepPreviousData: true,
  });
  return {
    events: enabled ? data?.events : undefined,
    fetchedAt: data?.fetchedAt ?? null,
    stale: data?.stale ?? false,
    isLoading: enabled && isLoading,
    error: error as Error | undefined,
  };
}
