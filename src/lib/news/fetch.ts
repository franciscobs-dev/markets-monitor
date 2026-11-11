import { parseGdelt, parseRss } from "./parse";
import { NewsSourceError, type NewsSource, type RawItem } from "./types";

const TIMEOUT_MS = 10_000;

/** Reads one source. Any failure (network, HTTP status, unreadable body) becomes a NewsSourceError. */
export async function fetchSource(source: NewsSource, fetchFn: typeof fetch = fetch, now: Date = new Date()): Promise<RawItem[]> {
  let response: Response;
  try {
    response = await fetchFn(source.url, {
      headers: { accept: "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9", "user-agent": "MarketsMonitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
  } catch (cause) {
    throw new NewsSourceError(`${source.id}: request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  if (!response.ok) throw new NewsSourceError(`${source.id}: HTTP ${response.status}`);
  const body = await response.text();
  return source.kind === "gdelt" ? parseGdelt(body, now) : parseRss(body, source.name, now);
}
