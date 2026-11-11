import "server-only";
import { getUser } from "../auth";
import { fetchSource } from "../news/fetch";
import type { RawItem } from "../news/types";
import { createFeedHandler } from "./feed";

/** Deterministic headlines for end-to-end tests (MARKET_PROVIDER=fake). */
async function loadFake(url: string): Promise<RawItem[]> {
  const at = new Date().toISOString();
  return [
    { url: "https://example.com/a", title: `Test headline for ${new URL(url).search.slice(0, 40)} - Example`, source: "Google News", publishedAt: at },
  ];
}

function wiring() {
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  return createFeedHandler({
    getUser,
    load: fake ? loadFake : (url) => fetchSource({ id: "google-news", name: "Google News", kind: "rss", url }),
  });
}

let handler: ReturnType<typeof wiring> | undefined;

/** GET /api/news/feed with the real session and Google News. */
export const feedHandler = (request: Request) => (handler ??= wiring())(request);
