/**
 * Google News RSS: one feed per country edition, in the country's language,
 * and a search feed for any topic. Editions checked with real requests on
 * 2026-11-11; countries without one (or whose edition answers with another
 * country's) use a search for the country's English name instead.
 */

const BASE = "https://news.google.com/rss";

/** Country → Google News edition language (hl / ceid suffix). */
export const EDITIONS: Record<string, string> = {
  US: "en", GB: "en", CA: "en", AU: "en", IN: "en", IE: "en", NZ: "en", ZA: "en", SG: "en", PH: "en", NG: "en",
  KE: "en", GH: "en", PK: "en", MY: "en", BW: "en", NA: "en", UG: "en", TZ: "en", ZW: "en", ET: "en", BD: "en",
  PT: "pt-150", BR: "pt-419", ES: "es", MX: "es-419", AR: "es-419", CO: "es-419", CL: "es-419", PE: "es-419",
  VE: "es-419", CU: "es-419", FR: "fr", BE: "fr", CH: "de", DE: "de", AT: "de", IT: "it", NL: "nl", PL: "pl",
  CZ: "cs", SK: "sk", HU: "hu", RO: "ro", BG: "bg", GR: "el", SE: "sv", NO: "no", FI: "fi", LT: "lt", LV: "lv",
  EE: "et", SI: "sl", RS: "sr", UA: "uk", RU: "ru", TR: "tr", IL: "he", EG: "ar", SA: "ar", AE: "ar", LB: "ar",
  MA: "fr", SN: "fr", JP: "ja", KR: "ko", CN: "zh-Hans", TW: "zh-Hant", HK: "zh-Hant", TH: "th", VN: "vi", ID: "id",
};

/** Every country the news filter offers, ISO 3166-1 alpha-2. */
export const COUNTRY_CODES = (
  "AD AE AF AG AL AM AO AR AT AU AZ BA BB BD BE BF BG BH BI BJ BN BO BR BS BT BW BY BZ CA CD CF CG CH CI CL CM CN CO " +
  "CR CU CV CY CZ DE DJ DK DM DO DZ EC EE EG ER ES ET FI FJ FM FR GA GB GD GE GH GM GN GQ GR GT GW GY HK HN HR HT HU " +
  "ID IE IL IN IQ IR IS IT JM JO JP KE KG KH KI KM KN KP KR KW KZ LA LB LC LI LK LR LS LT LU LV LY MA MC MD ME MG MH " +
  "MK ML MM MN MO MR MT MU MV MW MX MY MZ NA NE NG NI NL NO NP NR NZ OM PA PE PG PH PK PL PR PS PT PW PY QA RO RS RU " +
  "RW SA SB SC SD SE SG SI SK SL SM SN SO SR SS ST SV SY SZ TD TG TH TJ TL TM TN TO TR TT TV TW TZ UA UG US UY UZ VA " +
  "VC VE VN VU WS XK YE ZA ZM ZW"
).split(" ");

export const isCountryCode = (value: string | null): value is string => !!value && COUNTRY_CODES.includes(value);

const editionUrl = (country: string, lang: string) => `${BASE}?hl=${lang}&gl=${country}&ceid=${country}:${lang}`;

/** A search in the English (US) edition, limited to the last `days`. */
export const searchUrl = (query: string, days = 3) =>
  `${BASE}/search?q=${encodeURIComponent(`${query} when:${days}d`)}&hl=en-US&gl=US&ceid=US:en`;

/** English name of a country, for searches ("Kosovo", "Côte d’Ivoire"). */
export function englishName(country: string): string {
  try {
    return new Intl.DisplayNames(["en"], { type: "region" }).of(country) ?? country;
  } catch {
    return country;
  }
}

/**
 * The feed for a country. `local` is the country's own edition (its language,
 * its outlets) when it has one; `about` is English coverage about the country.
 */
export function countryFeedUrl(country: string, mode: "local" | "about"): string {
  const lang = EDITIONS[country];
  if (mode === "local" && lang) return editionUrl(country, lang);
  return searchUrl(`"${englishName(country)}"`);
}

/** Google appends " - Outlet" to every title; splits it off so the outlet shows as the source. */
export function splitOutlet(title: string): { title: string; outlet: string | null } {
  const at = title.lastIndexOf(" - ");
  if (at <= 0 || title.length - at > 60) return { title, outlet: null };
  return { title: title.slice(0, at).trim(), outlet: title.slice(at + 3).trim() || null };
}
