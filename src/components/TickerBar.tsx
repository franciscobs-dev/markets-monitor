"use client";

import Link from "next/link";
import { useLocale, useT } from "@/i18n";
import { useInstruments } from "@/hooks/useInstruments";
import { useQuotes } from "@/hooks/useQuotes";
import { formatAsOf, formatPct, formatPrice } from "@/lib/format";
import { directionClass, StaleMark } from "./QuoteTable";

/** Headline instruments, in display order. */
export const TICKER_IDS = ["sp500", "nasdaq100", "msci-de", "msci-jp", "eurusd", "usdjpy", "brent", "gold", "us10y", "btc"];

/**
 * A strip of headline quotes, each with its full name (including the ETF that
 * stands in for an index) and the time of its data. It scrolls sideways on
 * narrow screens instead of moving on its own.
 */
export function TickerBar({ ids = TICKER_IDS }: { ids?: string[] }) {
  const t = useT();
  const { locale } = useLocale();
  const { instruments } = useInstruments();
  const shown = ids.flatMap((id) => instruments.find((i) => i.id === id) ?? []);
  const { quotes } = useQuotes(shown);

  return (
    <ul className="relative flex min-h-9 items-stretch overflow-x-auto border-b border-line bg-panel text-[0.8125rem]">
      {shown.map((instrument) => {
        const quote = quotes.get(instrument.id);
        return (
          <li key={instrument.id} className="shrink-0 border-r border-line">
            <Link href={`/ativo/${instrument.id}`} className="flex h-full items-center gap-2 px-3 py-1.5 hover:bg-panel-2">
              <span className="text-muted">{instrument.name}</span>
              <span className="num font-medium">{quote ? formatPrice(quote.price, locale, instrument.assetClass) : "—"}</span>
              {quote && <span className={`num ${directionClass(quote.changePct)}`}>{formatPct(quote.changePct, locale)}</span>}
              {quote && (
                <span className="num text-xs text-muted">
                  <time dateTime={quote.asOf}>{formatAsOf(quote.asOf, locale, undefined, undefined, quote.dateOnly)}</time>
                  {quote.stale && <StaleMark label={t("table.stale")} />}
                </span>
              )}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
