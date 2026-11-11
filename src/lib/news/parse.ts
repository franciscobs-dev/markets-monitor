import { XMLParser } from "fast-xml-parser";
import { cleanText, safeUrl } from "./text";
import { NewsSourceError, type RawItem } from "./types";

export { cleanText, safeUrl } from "./text";

/** Offsets of zone abbreviations that `Date` does not understand on its own. */
const ZONES: Record<string, string> = {
  UT: "+0000", UTC: "+0000", GMT: "+0000", Z: "+0000", BST: "+0100", IST: "+0100", WET: "+0000", WEST: "+0100",
  CET: "+0100", CEST: "+0200", EET: "+0200", EEST: "+0300", MSK: "+0300", JST: "+0900", KST: "+0900", HKT: "+0800",
  SGT: "+0800", AEST: "+1000", AEDT: "+1100", EST: "-0500", EDT: "-0400", CST: "-0600", CDT: "-0500",
  MST: "-0700", MDT: "-0600", PST: "-0800", PDT: "-0700",
};

/** Feed date text in a form `Date` reads the same everywhere: known zone names become offsets, no zone means UTC. */
function normaliseDate(text: string): string {
  const named = /^(.*\d{1,2}:\d{2}(?::\d{2})?)\s+([A-Z]{1,4})$/.exec(text);
  if (named && ZONES[named[2]]) return `${named[1]} ${ZONES[named[2]]}`;
  if (/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(:\d{2}(\.\d+)?)?$/.test(text)) return `${text}Z`;
  if (/\d{1,2}:\d{2}(:\d{2})?$/.test(text)) return `${text} +0000`;
  return text;
}

/** ISO time of a feed date; a future date becomes `now`; an unreadable one gives null. */
function toIso(value: unknown, now: Date): string | null {
  const text = cleanText(value);
  if (!text) return null;
  const date = new Date(normaliseDate(text));
  if (Number.isNaN(date.getTime())) return null;
  return (date > now ? now : date).toISOString();
}

const asArray = <T,>(value: T | T[] | undefined): T[] => (value === undefined ? [] : Array.isArray(value) ? value : [value]);

const parser = new XMLParser({
  ignoreAttributes: false,
  attributeNamePrefix: "@",
  processEntities: false,
  htmlEntities: false,
  textNodeName: "#text",
  cdataPropName: false,
  trimValues: true,
});

type Node = Record<string, unknown>;
const textOf = (node: unknown): unknown => (node && typeof node === "object" ? (node as Node)["#text"] : node);

function atomLink(link: unknown): unknown {
  const links = asArray(link as Node | Node[]);
  const preferred = links.find((l) => typeof l === "object" && (!l["@rel"] || l["@rel"] === "alternate")) ?? links[0];
  return typeof preferred === "object" ? preferred?.["@href"] : preferred;
}

/** Headlines from an RSS 2.0 or Atom document. */
export function parseRss(xml: string, source: string, now: Date): RawItem[] {
  let doc: Node;
  try {
    doc = parser.parse(xml) as Node;
  } catch {
    throw new NewsSourceError("feed is not valid XML");
  }
  const rss = doc.rss as Node | undefined;
  const feed = doc.feed as Node | undefined;
  if (!rss && !feed) throw new NewsSourceError("document is not an RSS or Atom feed");

  const entries: { title: unknown; link: unknown; date: unknown }[] = rss
    ? asArray((rss.channel as Node | undefined)?.item as Node | Node[]).map((item) => ({
        title: textOf(item.title),
        link: textOf(item.link) ?? (item.guid && (item.guid as Node)["@isPermaLink"] !== "false" ? textOf(item.guid) : undefined),
        date: textOf(item.pubDate) ?? textOf(item["dc:date"]),
      }))
    : asArray(feed!.entry as Node | Node[]).map((entry) => ({
        title: textOf(entry.title),
        link: atomLink(entry.link),
        date: textOf(entry.published) ?? textOf(entry.updated),
      }));

  const items: RawItem[] = [];
  for (const entry of entries) {
    const title = cleanText(entry.title);
    const url = safeUrl(entry.link);
    const publishedAt = toIso(entry.date, now);
    if (title && url && publishedAt) items.push({ title, url, source, publishedAt });
  }
  // A feed full of entries that cannot be read is broken, not quiet.
  if (entries.length > 0 && items.length === 0) throw new NewsSourceError("feed has entries but none could be read");
  return items;
}

/** GDELT's `seendate` is YYYYMMDDTHHMMSSZ. */
function gdeltDate(value: unknown, now: Date): string | null {
  const match = typeof value === "string" ? /^(\d{4})(\d{2})(\d{2})T(\d{2})(\d{2})(\d{2})Z$/.exec(value) : null;
  if (!match) return null;
  const [, y, mo, d, h, mi, s] = match;
  return toIso(`${y}-${mo}-${d}T${h}:${mi}:${s}Z`, now);
}

/** Headlines from a GDELT DOC 2.0 `mode=artlist&format=json` response. */
export function parseGdelt(body: string, now: Date): RawItem[] {
  let doc: unknown;
  try {
    doc = JSON.parse(body);
  } catch {
    // GDELT answers rate limits and query errors with plain text.
    throw new NewsSourceError(`GDELT error: ${body.slice(0, 80)}`);
  }
  if (doc === null || typeof doc !== "object") throw new NewsSourceError("GDELT returned no object");
  const articles = (doc as { articles?: unknown }).articles;
  if (!Array.isArray(articles)) return [];
  const items: RawItem[] = [];
  for (const article of articles as Node[]) {
    const title = cleanText(article.title);
    const url = safeUrl(article.url);
    const publishedAt = gdeltDate(article.seendate, now);
    const source = cleanText(article.domain);
    if (title && url && publishedAt && source) items.push({ title, url, source, publishedAt });
  }
  if (articles.length > 0 && items.length === 0) throw new NewsSourceError("GDELT articles could not be read");
  return items;
}
