import type { AssetClass } from "./market/types";

export type Locale = "pt" | "en";

const INTL_LOCALE: Record<Locale, string> = { pt: "pt-PT", en: "en-US" };
const MINUS = "−";

function fixed(n: number, locale: Locale, decimals: number) {
  return new Intl.NumberFormat(INTL_LOCALE[locale], {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
    useGrouping: "always",
  }).format(n);
}

/** Magnitude and sign as separate parts, so a value that rounds to zero carries no sign. */
function signed(n: number, locale: Locale, decimals: number) {
  const magnitude = fixed(Math.abs(n), locale, decimals);
  const isZero = Number(Math.abs(n).toFixed(decimals)) === 0;
  return `${isZero ? "" : n > 0 ? "+" : MINUS}${magnitude}`;
}

/** Last price. Values below 10 keep four decimals (forex, small coins); rates are percentages. */
export function formatPrice(n: number, locale: Locale, assetClass?: AssetClass): string {
  if (assetClass === "rate") return `${fixed(n, locale, 2)}%`;
  return fixed(n, locale, Math.abs(n) < 10 ? 4 : 2);
}

/**
 * Absolute change, always signed except for zero. It uses the same number of
 * decimals as the price it belongs to, so the two columns read together.
 */
export function formatChange(n: number, locale: Locale, price: number): string {
  return signed(n, locale, Math.abs(price) < 10 ? 4 : 2);
}

/** Percentage change, always signed except for zero. */
export function formatPct(n: number, locale: Locale): string {
  return `${signed(n, locale, 2)}%`;
}

/**
 * Time of a data point: HH:mm when it is from today, otherwise day and month.
 * A date-only value (daily series) always shows its own calendar date, read in
 * UTC, so it does not shift a day or gain a made-up time in the viewer's zone.
 */
export function formatAsOf(iso: string, locale: Locale, now: Date = new Date(), timeZone?: string, dateOnly = false): string {
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return "—";
  if (dateOnly) timeZone = "UTC";
  const dayKey = (d: Date) => new Intl.DateTimeFormat("en-CA", { timeZone, dateStyle: "short" }).format(d);
  if (!dateOnly && dayKey(date) === dayKey(now)) {
    return new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone, hour: "2-digit", minute: "2-digit", hourCycle: "h23" }).format(date);
  }
  // Day and month are formatted apart: some locales turn { day, month: "short" } into "9/11".
  const day = new Intl.DateTimeFormat("en-US", { timeZone, day: "numeric" }).format(date);
  const month = new Intl.DateTimeFormat(INTL_LOCALE[locale], { timeZone, month: "short" }).format(date).replace(/\.$/, "");
  return locale === "en" ? `${month} ${day}` : `${day} ${month}`;
}

/** Age of a headline: "agora", "há 5 min", "há 3 h"; after a day, the date. */
export function formatRelative(iso: string, locale: Locale, now: Date = new Date(), timeZone?: string): string {
  const time = Date.parse(iso);
  if (Number.isNaN(time)) return "—";
  const minutes = Math.floor((now.getTime() - time) / 60_000);
  if (minutes < 1) return locale === "pt" ? "agora" : "just now";
  const rtf = new Intl.RelativeTimeFormat(INTL_LOCALE[locale], { numeric: "always", style: "short" });
  // Abbreviations end with a dot in some locales ("5 min. ago"); the dot adds nothing here.
  const clean = (text: string) => text.replace(/\.(?=\s|$)/g, "");
  if (minutes < 60) return clean(rtf.format(-minutes, "minute"));
  const hours = Math.floor(minutes / 60);
  if (hours < 24) return clean(rtf.format(-hours, "hour"));
  return formatAsOf(iso, locale, now, timeZone);
}
