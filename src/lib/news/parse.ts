import { XMLParser } from "fast-xml-parser";
import { NewsSourceError, type RawItem } from "./types";

const ENTITIES: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'", nbsp: " " };

/** Plain text from a feed field: script/style blocks and tags removed, entities decoded, spaces collapsed. */
export function cleanText(value: unknown): string {
  let text = typeof value === "string" ? value : value == null ? "" : String(value);
  // Entities first, so an encoded tag (&lt;b&gt;) is removed like a literal one.
  for (let pass = 0; pass < 2; pass += 1) {
    text = text.replace(/&(#x[0-9a-f]+|#\d+|[a-z]+);/gi, (whole, code: string) => {
      if (code[0] === "#") {
        const n = code[1].toLowerCase() === "x" ? parseInt(code.slice(2), 16) : parseInt(code.slice(1), 10);
        return Number.isFinite(n) && n > 0 && n < 0x110000 ? String.fromCodePoint(n) : "";
      }
      return ENTITIES[code.toLowerCase()] ?? whole;
    });
  }
  return text
    .replace(/<(script|style)[\s\S]*?<\/\1>/gi, "")
    .replace(/<[^>]*>/g, "")
    .replace(/\s+/g, " ")
    .trim();
}

/** The link if it is an absolute http(s) URL, otherwise null. Anything else (javascript:, data:, relative) is refused. */
export function safeUrl(value: unknown): string | null {
  if (typeof value !== "string") return null;
  try {
    const url = new URL(value.trim());
    if ((url.protocol === "http:" || url.protocol === "https:") && url.hostname) return url.toString();
  } catch {
    // not an absolute URL
  }
  return null;
}

/** ISO time of a feed date; a future date becomes `now`; an unreadable one gives null. */
function toIso(value: unknown, now: Date): string | null {
  const text = cleanText(value);
  if (!text) return null;
  const date = new Date(text);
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
  return items;
}
