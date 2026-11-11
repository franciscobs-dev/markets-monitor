"use client";

import Link from "next/link";
import { useLocale } from "@/i18n";
import { useInstruments } from "@/hooks/useInstruments";
import { useQuotes } from "@/hooks/useQuotes";
import { formatPct, formatPrice } from "@/lib/format";
import { directionClass } from "./QuoteTable";

/** Headline instruments, in display order. */
export const TICKER_IDS = ["sp500", "nasdaq100", "msci-de", "msci-jp", "eurusd", "usdjpy", "brent", "gold", "us10y", "btc"];

/** "S&P 500 (via SPY)" -> "S&P 500": the strip has no room for the source note. */
export const shortName = (name: string) => name.replace(/\s*\(.*\)\s*$/, "");

/** A strip of headline quotes. It scrolls sideways on narrow screens instead of moving on its own. */
export function TickerBar({ ids = TICKER_IDS }: { ids?: string[] }) {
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
            <Link href={`/ativo/${instrument.id}`} title={instrument.name} className="flex h-full items-center gap-2 px-3 py-1.5 hover:bg-panel-2">
              <span className="text-muted">{shortName(instrument.name)}</span>
              <span className="num font-medium">{quote ? formatPrice(quote.price, locale, instrument.assetClass) : "—"}</span>
              {quote && <span className={`num ${directionClass(quote.changePct)}`}>{formatPct(quote.changePct, locale)}</span>}
            </Link>
          </li>
        );
      })}
    </ul>
  );
}
