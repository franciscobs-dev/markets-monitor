"use client";

import type { FeatureCollection } from "geojson";
import useSWR from "swr";
import { fetchJson } from "@/lib/fetcher";

/** Submarine cables; nothing is requested while the layer is off. */
export function useCables(enabled: boolean) {
  const { data, error, isLoading } = useSWR<FeatureCollection>(enabled ? "/api/geo/cables" : null, fetchJson, {
    revalidateOnFocus: false,
    revalidateIfStale: false,
    shouldRetryOnError: false,
  });
  return { cables: enabled ? data ?? null : null, isLoading: enabled && isLoading, error: error as Error | undefined };
}
