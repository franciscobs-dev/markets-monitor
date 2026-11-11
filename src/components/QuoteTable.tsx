"use client";

import Link from "next/link";
import { useLocale, useT } from "@/i18n";
import type { PublicInstrument } from "@/lib/api/handlers";
import { formatAsOf, formatChange, formatPct, formatPrice } from "@/lib/format";
import type { Quote } from "@/lib/market/types";
import { useQuotes } from "@/hooks/useQuotes";

/** Colour class for a change. The sign in the text carries the same information. */
export const directionClass = (n: number) => (n > 0 ? "text-up" : n < 0 ? "text-down" : "text-muted");

export function StaleMark({ label }: { label: string }) {
  return (
    <span className="ml-1 inline-flex text-warn" title={label}>
      <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="currentColor">
        <path d="M8 1.5 15 14H1L8 1.5Zm-.75 4.75v4h1.5v-4h-1.5Zm0 5.25V13h1.5v-1.5h-1.5Z" />
      </svg>
      <span className="sr-only">{label}</span>
    </span>
  );
}

/**
 * Table of quotes for a list of instruments. Every figure carries the time of
 * its data; delayed and out-of-date values are marked as such, and a missing
 * value is shown as unavailable instead of a number.
 */
export function QuoteTable({ instruments, onRemove, now, timeZone }: {
  instruments: PublicInstrument[];
  onRemove?: (id: string) => void;
  /** Reference time and zone for the time column; only tests need to set them. */
  now?: Date;
  timeZone?: string;
}) {
  const t = useT();
  const { locale } = useLocale();
  const { quotes, isLoading, error } = useQuotes(instruments);
  const loading = isLoading && quotes.size === 0;

  const cells = (instrument: PublicInstrument, quote: Quote | undefined) => {
    if (loading) {
      return [0, 1, 2, 3].map((n) => (
        <td key={n} className="num px-3 py-2"><span className="inline-block h-3 w-12 animate-pulse rounded bg-panel-2" /></td>
      ));
    }
    if (!quote) {
      return <td colSpan={4} className="num px-3 py-2 text-muted">{t("table.unavailable")}</td>;
    }
    const tone = directionClass(quote.changePct);
    return (
      <>
        <td className="num px-3 py-2 font-medium">{formatPrice(quote.price, locale, instrument.assetClass)}</td>
        <td className={`num hidden px-3 py-2 sm:table-cell ${tone}`}>{formatChange(quote.change, locale, quote.price)}</td>
        <td className="num px-3 py-2"><span className={tone}>{formatPct(quote.changePct, locale)}</span></td>
        <td className="num px-3 py-2 text-muted">
          {quote.delayed && <span className="mr-1.5 rounded border border-line px-1 text-[0.6875rem] text-muted">{t("table.delayed")}</span>}
          <time dateTime={quote.asOf}>{formatAsOf(quote.asOf, locale, now, timeZone, quote.dateOnly)}</time>
          {quote.stale && <StaleMark label={t("table.stale")} />}
        </td>
      </>
    );
  };

  return (
    // relative: keeps visually hidden labels inside the scroll area, so they cannot widen the page.
    <div className="relative overflow-x-auto">
      {error && <p role="alert" className="px-3 py-2 text-down">{t("table.error")}</p>}
      <table className="w-full border-collapse" aria-busy={loading}>
        <thead>
          <tr className="text-xs text-muted">
            <th scope="col" className="sticky top-0 z-[1] border-b border-line bg-panel px-3 py-2 text-left font-medium">{t("table.name")}</th>
            <th scope="col" className="num sticky top-0 z-[1] border-b border-line bg-panel px-3 py-2 font-medium">{t("table.last")}</th>
            <th scope="col" className="num sticky top-0 z-[1] hidden border-b border-line bg-panel px-3 py-2 font-medium sm:table-cell">{t("table.change")}</th>
            <th scope="col" className="num sticky top-0 z-[1] border-b border-line bg-panel px-3 py-2 font-medium">{t("table.changePct")}</th>
            <th scope="col" className="num sticky top-0 z-[1] border-b border-line bg-panel px-3 py-2 font-medium">{t("table.time")}</th>
            {onRemove && <th scope="col" className="sticky top-0 z-[1] w-8 border-b border-line bg-panel px-1 py-2"><span className="sr-only">{t("table.actions")}</span></th>}
          </tr>
        </thead>
        <tbody>
          {instruments.map((instrument) => (
            <tr key={instrument.id} className="border-b border-line/60 last:border-0 hover:bg-panel-2">
              <th scope="row" className="max-w-56 truncate px-3 py-2 text-left font-normal">
                <Link href={`/ativo/${instrument.id}`} className="hover:text-accent hover:underline">{instrument.name}</Link>
              </th>
              {cells(instrument, quotes.get(instrument.id))}
              {onRemove && (
                <td className="px-1 py-2 text-center">
                  <button type="button" onClick={() => onRemove(instrument.id)} aria-label={`${t("table.remove")} ${instrument.name}`}
                    className="rounded p-1 text-muted hover:bg-line hover:text-text">
                    <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5" fill="none" stroke="currentColor" strokeWidth="1.75">
                      <path d="m4 4 8 8M12 4l-8 8" />
                    </svg>
                  </button>
                </td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
      {loading && <p className="sr-only" role="status">{t("table.loading")}</p>}
    </div>
  );
}
