import type { NewsItem } from "./types";

/** Minimum share of significant words two headlines must have in common to be the same story. */
export const SIMILARITY = 0.35;
/** Headlines further apart in time are never the same story. */
export const MAX_GAP_HOURS = 12;
/** A story's weight halves every this many hours after its latest headline. */
export const HALF_LIFE_HOURS = 6;

const STOP_WORDS = new Set(
  ("the and for with from that this into over amid after before about against says said will would could should has have had are was were " +
    "its their they them his her who what when where why how than then there here been being also just more most new not but out off now " +
    "again your you our all any can may might one two per via vs")
    .split(" "),
);

/** Significant words of a headline: lowercase, at least 3 characters, no stop words, a plural "s" removed. */
export function tokens(title: string): Set<string> {
  const result = new Set<string>();
  for (const raw of title.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 3 || STOP_WORDS.has(raw)) continue;
    result.add(raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw);
  }
  return result;
}

function jaccard(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared / (a.size + b.size - shared);
}

export type Cluster = { lead: NewsItem; items: NewsItem[]; sources: string[]; score: number };

/**
 * Groups headlines about the same story and ranks the groups by how many
 * distinct sources cover them, discounted by the age of the latest headline.
 */
export function clusterItems(items: NewsItem[], now: Date): Cluster[] {
  const newestFirst = [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const groups: { members: { item: NewsItem; words: Set<string> }[] }[] = [];

  for (const item of newestFirst) {
    const words = tokens(item.title);
    const time = Date.parse(item.publishedAt);
    // A headline with fewer than two significant words is too vague to match anything.
    const group =
      words.size < 2
        ? undefined
        : groups.find(({ members }) => {
            const newest = Date.parse(members[0].item.publishedAt);
            if (Math.abs(newest - time) > MAX_GAP_HOURS * 3_600_000) return false;
            return members.some((m) => m.words.size >= 2 && jaccard(words, m.words) >= SIMILARITY);
          });
    if (group) group.members.push({ item, words });
    else groups.push({ members: [{ item, words }] });
  }

  return groups
    .map(({ members }) => {
      const lead = members[0].item;
      const sources = [...new Set(members.map((m) => m.item.source))].sort();
      const ageHours = Math.max(0, (now.getTime() - Date.parse(lead.publishedAt)) / 3_600_000);
      return { lead, items: members.map((m) => m.item), sources, score: sources.length * 0.5 ** (ageHours / HALF_LIFE_HOURS) };
    })
    .sort((a, b) => b.score - a.score);
}
