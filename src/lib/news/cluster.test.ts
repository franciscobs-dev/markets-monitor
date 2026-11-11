import { clusterItems, tokens } from "./cluster";
import type { NewsItem } from "./types";

const NOW = new Date("2026-11-11T12:00:00Z");
const hoursAgo = (h: number) => new Date(NOW.getTime() - h * 3_600_000).toISOString();
let n = 0;
const item = (title: string, source: string, ageHours: number): NewsItem => ({
  id: `i${n++}`, title, source, url: `https://x.test/${n}`, publishedAt: hoursAgo(ageHours), fetchedAt: NOW.toISOString(),
  regions: [], assetClasses: [], instrumentIds: [],
});

test("tokens are lowercase significant words, without stop words or short words, plural 's' removed", () => {
  expect(tokens("The Fed's rate cut: what it means for US stocks")).toEqual(new Set(["fed", "rate", "cut", "mean", "stock"]));
  expect(tokens("Prices: gross losses")).toEqual(new Set(["price", "gross", "losse"]));
});

test("the same story from several sources forms one cluster led by the newest item", () => {
  const items = [
    item("Oil prices jump after OPEC+ extends output cuts", "reuters.com", 2),
    item("OPEC+ extends output cuts, oil prices jump", "BBC Business", 1),
    item("Oil jumps as OPEC+ agrees to extend cuts", "ft.com", 0.5),
    item("Apple unveils new iPhone", "cnbc.com", 0.2),
  ];
  const clusters = clusterItems(items, NOW);
  expect(clusters).toHaveLength(2);
  expect(clusters[0].lead.source).toBe("ft.com");
  expect(clusters[0].sources).toEqual(["BBC Business", "ft.com", "reuters.com"]);
  expect(clusters[1].sources).toEqual(["cnbc.com"]);
});

test("the same source repeating a story counts once", () => {
  const clusters = clusterItems([
    item("Oil prices jump after OPEC+ extends output cuts", "reuters.com", 2),
    item("Oil prices jump after OPEC+ extends output cuts again", "reuters.com", 1),
  ], NOW);
  expect(clusters).toHaveLength(1);
  expect(clusters[0].sources).toEqual(["reuters.com"]);
});

test("stories more than 12 hours apart are not joined", () => {
  const clusters = clusterItems([
    item("Oil prices jump after OPEC+ extends output cuts", "reuters.com", 13),
    item("Oil prices jump after OPEC+ extends output cuts", "ft.com", 0),
  ], NOW);
  expect(clusters).toHaveLength(2);
});

test("score is sources × half-life decay of 6 hours", () => {
  const [cluster] = clusterItems([item("Bank of Japan raises rates", "a", 6), item("Bank of Japan raises rates again", "b", 6)], NOW);
  expect(cluster.score).toBeCloseTo(2 * 0.5, 6);
});

test("a widely covered story outranks a fresher single report", () => {
  const clusters = clusterItems([
    item("Oil prices jump after OPEC+ extends output cuts", "a", 3),
    item("OPEC+ extends output cuts, oil prices jump", "b", 3),
    item("Oil jumps as OPEC+ extends output cuts", "c", 3),
    item("Small company issues statement", "d", 0),
  ], NOW);
  expect(clusters[0].sources).toHaveLength(3);
});

test("titles with no significant words never join others", () => {
  const clusters = clusterItems([item("The end", "a", 1), item("The end", "b", 1)], NOW);
  expect(clusters).toHaveLength(2);
});
