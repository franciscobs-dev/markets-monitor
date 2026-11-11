"use client";

import useSWR from "swr";
import type { CountryActivity } from "@/lib/geo/gdelt-cloud";
import { fetchJson } from "@/lib/fetcher";

type ActivityResponse = { configured: false } | { configured: true; date: string; countries: Record<string, CountryActivity>; fetchedAt: string };

/** Today's GDELT Cloud activity per country; `configured` is false when no key is set on the server. */
export function useActivity(enabled = true) {
  const { data, error, isLoading } = useSWR<ActivityResponse>(enabled ? "/api/geo/activity" : null, fetchJson, {
    refreshInterval: 30 * 60_000,
    refreshWhenHidden: false,
    revalidateOnFocus: false,
  });
  return {
    configured: data ? data.configured : null,
    countries: data && data.configured ? data.countries : undefined,
    date: data && data.configured ? data.date : undefined,
    isLoading,
    error: error as Error | undefined,
  };
}
