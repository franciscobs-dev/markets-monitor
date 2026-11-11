import { parseGdelt, parseRss } from "./parse";
import { NewsSourceError, type NewsSource, type RawItem } from "./types";

const TIMEOUT_MS = 10_000;
/** Feeds are a few hundred KB at most; anything far larger is refused before it is parsed. */
export const MAX_FEED_BYTES = 2 * 1024 * 1024;

/** Reads a body up to `max` bytes; stops and throws as soon as it is exceeded. */
async function readCapped(response: Response, max: number): Promise<string> {
  const declared = Number(response.headers.get("content-length"));
  if (Number.isFinite(declared) && declared > max) throw new NewsSourceError(`response of ${declared} bytes is too large`);
  if (!response.body) return "";
  const reader = response.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > max) {
      await reader.cancel().catch(() => {});
      throw new NewsSourceError("response is too large");
    }
    chunks.push(value);
  }
  return new TextDecoder().decode(Buffer.concat(chunks));
}

/** Reads one source. Any failure (network, HTTP status, unreadable body) becomes a NewsSourceError. */
export async function fetchSource(source: NewsSource, fetchFn: typeof fetch = fetch, now: Date = new Date()): Promise<RawItem[]> {
  let body: string;
  try {
    const response = await fetchFn(source.url, {
      headers: { accept: "application/rss+xml, application/atom+xml, application/xml, application/json, text/xml;q=0.9", "user-agent": "MarketsMonitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) throw new NewsSourceError(`${source.id}: HTTP ${response.status}`);
    // Inside the try: a timeout while the body is still arriving is a source failure too.
    body = await readCapped(response, MAX_FEED_BYTES);
  } catch (cause) {
    if (cause instanceof NewsSourceError) throw cause;
    throw new NewsSourceError(`${source.id}: request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  return source.kind === "gdelt" ? parseGdelt(body, now) : parseRss(body, source.name, now);
}
