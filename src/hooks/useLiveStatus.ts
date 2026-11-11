"use client";

import useSWR from "swr";
import type { LiveStatus } from "@/lib/api/live";
import { fetchJson } from "@/lib/fetcher";

type LiveResponse = { channels: Record<string, LiveStatus>; fetchedAt: string | null };

/** Which TV channels are live now and the video each plays; empty until the server answers. */
export function useLiveStatus() {
  const { data } = useSWR<LiveResponse>("/api/live", fetchJson, {
    refreshInterval: 10 * 60_000,
    refreshWhenHidden: false,
    revalidateOnFocus: false,
    shouldRetryOnError: false,
  });
  return data?.channels ?? {};
}
