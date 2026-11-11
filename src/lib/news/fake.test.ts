// @vitest-environment node
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { FAKE_NEWS_SOURCES, fetchFakeSource } from "./fake";
import { NewsSourceError } from "./types";

const NOW = new Date("2026-11-11T12:00:00Z");
afterEach(() => vi.unstubAllEnvs());

test("each fake source returns its own stories, dated relative to now", async () => {
  const items = await fetchFakeSource(FAKE_NEWS_SOURCES[0], NOW);
  expect(items.length).toBeGreaterThan(0);
  items.forEach((i) => expect(i.source).toBe("Fake Wire"));
  expect(items[0].publishedAt).toBe("2026-11-11T11:52:00.000Z");
});

test("the fake source fails while the failure file exists", async () => {
  const file = join(mkdtempSync(join(tmpdir(), "mm-")), "fail");
  vi.stubEnv("MARKET_PROVIDER_FAIL_FILE", file);
  writeFileSync(file, "");
  await expect(fetchFakeSource(FAKE_NEWS_SOURCES[0], NOW)).rejects.toBeInstanceOf(NewsSourceError);
  rmSync(file);
  await expect(fetchFakeSource(FAKE_NEWS_SOURCES[0], NOW)).resolves.not.toHaveLength(0);
});
