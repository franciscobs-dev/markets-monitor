"use client";

import useSWR from "swr";
import type { PublicInstrument } from "@/lib/api/handlers";
import { fetchJson } from "@/lib/fetcher";

const EMPTY: PublicInstrument[] = [];

/** The whole instrument catalog, fetched once and shared by every panel. */
export function useInstruments() {
  const { data, error, isLoading } = useSWR<{ instruments: PublicInstrument[] }>("/api/instruments", fetchJson, {
    revalidateOnFocus: false,
    dedupingInterval: 5 * 60_000,
  });
  return { instruments: data?.instruments ?? EMPTY, isLoading, error: error as Error | undefined };
}
