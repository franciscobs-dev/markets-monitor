import { outletOf } from "./text";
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

/**
 * Words found in many unrelated market headlines. They do not identify a
 * story, so they are ignored when comparing headlines ("US stocks fall" and
 * "Asian stocks fall" are different stories).
 */
const GENERIC_WORDS = new Set(
  ("stock share market price fall rise jump drop gain slide slump surge climb rally trade trading investor " +
    "update live week day year today news report global world economy economic deal plan percent record high low")
    .split(" "),
);
/** A headline needs this many distinguishing words to be compared at all. */
const MIN_WORDS = 3;
/** Two headlines must share at least this many words. */
const MIN_SHARED = 2;

/** Significant words of a headline: lowercase, at least 3 characters, no stop words, a plural "s" removed. */
export function tokens(title: string): Set<string> {
  const result = new Set<string>();
  for (const raw of title.toLowerCase().split(/[^\p{L}\p{N}]+/u)) {
    if (raw.length < 3 || STOP_WORDS.has(raw)) continue;
    result.add(raw.length > 3 && raw.endsWith("s") && !raw.endsWith("ss") ? raw.slice(0, -1) : raw);
  }
  return result;
}

/** The words that tell one story from another: significant words minus generic market vocabulary. */
function distinctive(title: string): Set<string> {
  const result = new Set<string>();
  for (const word of tokens(title)) if (!GENERIC_WORDS.has(word)) result.add(word);
  return result;
}

function sharedCount(a: Set<string>, b: Set<string>): number {
  let shared = 0;
  for (const word of a) if (b.has(word)) shared += 1;
  return shared;
}

function similar(a: Set<string>, b: Set<string>): boolean {
  if (a.size < MIN_WORDS || b.size < MIN_WORDS) return false;
  const shared = sharedCount(a, b);
  return shared >= MIN_SHARED && shared / (a.size + b.size - shared) >= SIMILARITY;
}

export type Cluster = { lead: NewsItem; items: NewsItem[]; sources: string[]; score: number };

/**
 * Groups headlines about the same story and ranks the groups by how many
 * distinct outlets cover them, discounted by the age of the latest headline.
 * A headline joins a group only if it matches the group's lead (its newest
 * headline), so loosely related stories cannot chain into one group.
 */
export function clusterItems(items: NewsItem[], now: Date): Cluster[] {
  const newestFirst = [...items].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt));
  const groups: { members: { item: NewsItem; words: Set<string> }[] }[] = [];

  for (const item of newestFirst) {
    const words = distinctive(item.title);
    const time = Date.parse(item.publishedAt);
    const group = groups.find(({ members }) => {
      const lead = members[0];
      if (Math.abs(Date.parse(lead.item.publishedAt) - time) > MAX_GAP_HOURS * 3_600_000) return false;
      return similar(words, lead.words);
    });
    if (group) group.members.push({ item, words });
    else groups.push({ members: [{ item, words }] });
  }

  return groups
    .map(({ members }) => {
      const lead = members[0].item;
      // One name per outlet: an outlet's several feeds, or its articles seen via GDELT, count once.
      const byOutlet = new Map<string, string>();
      for (const { item } of members) if (!byOutlet.has(outletOf(item.url))) byOutlet.set(outletOf(item.url), item.source);
      const sources = [...byOutlet.values()].sort();
      const ageHours = Math.max(0, (now.getTime() - Date.parse(lead.publishedAt)) / 3_600_000);
      return { lead, items: members.map((m) => m.item), sources, score: sources.length * 0.5 ** (ageHours / HALF_LIFE_HOURS) };
    })
    .sort((a, b) => b.score - a.score);
}
