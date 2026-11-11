"use client";

import { useLocale, useT } from "@/i18n";
import { useQuotes } from "@/hooks/useQuotes";
import type { PublicInstrument } from "@/lib/api/handlers";
import { formatAsOf, formatChange, formatPct, formatPrice } from "@/lib/format";
import { directionClass } from "./QuoteTable";

/** Name, class and current quote of one instrument. */
export function InstrumentHeader({ instrument }: { instrument: PublicInstrument }) {
  const t = useT();
  const { locale } = useLocale();
  const list = [instrument];
  const { quotes, isLoading } = useQuotes(list);
  const quote = quotes.get(instrument.id);

  return (
    <div className="flex flex-wrap items-end justify-between gap-4 p-4">
      <div className="min-w-0">
        <h1 className="text-xl font-semibold text-balance">{instrument.name}</h1>
        <p className="mt-1 text-muted">
          {t(`class.${instrument.assetClass}`)} · {t("instrument.currency")}: {instrument.currency}
        </p>
      </div>
      <div className="text-right">
        {quote ? (
          <>
            <p className="num text-3xl font-semibold">{formatPrice(quote.price, locale, instrument.assetClass)}</p>
            <p className={`num ${directionClass(quote.changePct)}`}>
              {formatChange(quote.change, locale, quote.price)} ({formatPct(quote.changePct, locale)})
            </p>
            <p className="num text-xs text-muted">
              {quote.delayed && <span className="mr-1.5 rounded border border-line px-1">{t("table.delayed")}</span>}
              <time dateTime={quote.asOf}>{formatAsOf(quote.asOf, locale, undefined, undefined, quote.dateOnly)}</time>
              {quote.stale && <span className="ml-1.5 text-warn">{t("table.stale")}</span>}
            </p>
          </>
        ) : (
          <p className="text-muted" role="status">{isLoading ? t("table.loading") : t("table.unavailable")}</p>
        )}
      </div>
    </div>
  );
}
