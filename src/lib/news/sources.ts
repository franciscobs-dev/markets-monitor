import type { NewsSource } from "./types";

/** Markets, economy and geopolitics that move prices, in English (GDELT query syntax). */
const GDELT_QUERY =
  '(markets OR stocks OR inflation OR "central bank" OR "interest rates" OR oil OR tariffs OR recession OR sanctions OR bitcoin) sourcelang:english';

/**
 * News sources. Adding an RSS feed is adding a line here. Hosts verified with
 * real requests are listed in docs/providers.md; the others follow the RSS or
 * Atom standard and show in the failed-sources footer if they stop working.
 */
export const NEWS_SOURCES: NewsSource[] = [
  { id: "bbc-business", name: "BBC Business", kind: "rss", url: "https://feeds.bbci.co.uk/news/business/rss.xml" },
  { id: "bbc-world", name: "BBC World", kind: "rss", url: "https://feeds.bbci.co.uk/news/world/rss.xml" },
  { id: "guardian-business", name: "The Guardian Business", kind: "rss", url: "https://www.theguardian.com/uk/business/rss" },
  { id: "guardian-world", name: "The Guardian World", kind: "rss", url: "https://www.theguardian.com/world/rss" },
  { id: "cnbc", name: "CNBC", kind: "rss", url: "https://www.cnbc.com/id/100003114/device/rss/rss.html" },
  { id: "fed", name: "Federal Reserve", kind: "rss", url: "https://www.federalreserve.gov/feeds/press_all.xml" },
  { id: "ecb", name: "BCE / ECB", kind: "rss", url: "https://www.ecb.europa.eu/rss/press.html" },
  {
    id: "gdelt",
    name: "GDELT",
    kind: "gdelt",
    url: `https://api.gdeltproject.org/api/v2/doc/doc?query=${encodeURIComponent(GDELT_QUERY)}&mode=artlist&format=json&maxrecords=75&sort=datedesc&timespan=3h`,
  },
];
