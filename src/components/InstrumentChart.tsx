"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import useSWR from "swr";
import { useLocale, useT } from "@/i18n";
import { fetchJson } from "@/lib/fetcher";
import { RANGES, type Candle, type Range } from "@/lib/market/types";
import { useTheme } from "./ThemeProvider";

// The chart library draws on a canvas and needs the browser.
const ChartCanvas = dynamic(() => import("./ChartCanvas"), { ssr: false });

/** Historical chart of an instrument with a range selector. */
export function InstrumentChart({ instrumentId }: { instrumentId: string }) {
  const t = useT();
  const { theme } = useTheme();
  const { locale } = useLocale();
  const [range, setRange] = useState<Range>("1Y");
  const { data, error, isLoading } = useSWR<{ candles: Candle[] }>(
    `/api/history?id=${instrumentId}&range=${range}`,
    fetchJson,
    { revalidateOnFocus: false, shouldRetryOnError: false },
  );
  const points = useMemo(() => (data?.candles ?? []).map((c) => ({ time: c.time, value: c.close })), [data]);
  const unavailable = Boolean(error) || (data !== undefined && points.length === 0);

  return (
    <div>
      <fieldset className="flex items-center gap-1 border-b border-line px-3 py-2">
        <legend className="sr-only">{t("instrument.range")}</legend>
        {RANGES.map((option) => (
          <label key={option}
            className={`cursor-pointer rounded-md px-2.5 py-1 has-[:focus-visible]:outline-2 has-[:focus-visible]:outline-offset-2 has-[:focus-visible]:outline-[var(--focus)] ${option === range ? "bg-panel-2 text-text" : "text-muted hover:text-text"}`}>
            <input type="radio" name="range" value={option} checked={option === range} onChange={() => setRange(option)} className="sr-only" />
            {t(`range.${option}`)}
          </label>
        ))}
      </fieldset>
      <div className="h-80 p-2 sm:h-96">
        {unavailable ? (
          <p role="status" className="flex h-full items-center justify-center text-muted">{t("instrument.historyUnavailable")}</p>
        ) : isLoading || !data ? (
          <p role="status" className="flex h-full items-center justify-center text-muted">{t("instrument.historyLoading")}</p>
        ) : (
          <ChartCanvas points={points} themeKey={theme} locale={locale === "pt" ? "pt-PT" : "en-US"} />
        )}
      </div>
    </div>
  );
}
