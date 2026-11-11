import { existsSync } from "node:fs";
import { NewsSourceError, type NewsSource, type RawItem } from "./types";

export const FAKE_NEWS_SOURCES: NewsSource[] = [
  { id: "fake-wire", name: "Fake Wire", kind: "rss", url: "https://fake.test/wire" },
  { id: "fake-desk", name: "Fake Desk", kind: "rss", url: "https://fake.test/desk" },
];

/** Headlines relative to `now`, so "breaking" and the 48-hour window behave as with real feeds. */
const STORIES: { title: string; minutesAgo: number; source: string }[] = [
  { title: "Oil prices jump after OPEC+ extends output cuts", minutesAgo: 8, source: "Fake Wire" },
  { title: "OPEC+ extends output cuts, oil prices jump", minutesAgo: 20, source: "Fake Desk" },
  { title: "ECB signals December rate cut as inflation eases", minutesAgo: 45, source: "Fake Wire" },
  { title: "Bitcoin slides below key level as crypto selloff deepens", minutesAgo: 90, source: "Fake Desk" },
  { title: "Japan's Nikkei rallies as yen weakens", minutesAgo: 180, source: "Fake Wire" },
];

/**
 * Deterministic news source for end-to-end tests (MARKET_PROVIDER=fake).
 * Fails while the file named by MARKET_PROVIDER_FAIL_FILE exists.
 */
export async function fetchFakeSource(source: NewsSource, now: Date): Promise<RawItem[]> {
  const failFile = process.env.MARKET_PROVIDER_FAIL_FILE;
  if (failFile && existsSync(failFile)) throw new NewsSourceError("fake news source told to fail");
  return STORIES.filter((story) => story.source === source.name).map((story) => ({
    title: story.title,
    source: story.source,
    // One host per fake outlet: outlets are told apart by domain.
    url: `https://${source.id}.example/news/${encodeURIComponent(story.title)}`,
    publishedAt: new Date(now.getTime() - story.minutesAgo * 60_000).toISOString(),
  }));
}
