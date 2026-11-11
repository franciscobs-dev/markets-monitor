import type { AssetClass } from "../market/types";

export type Region = "americas" | "europe" | "asia" | "mea";
export const REGIONS: Region[] = ["americas", "europe", "asia", "mea"];

/** A headline as read from a source, before tagging. */
export type RawItem = { url: string; title: string; source: string; publishedAt: string };

/** A stored headline. */
export type NewsItem = RawItem & {
  id: string;
  fetchedAt: string;
  regions: Region[];
  assetClasses: AssetClass[];
  instrumentIds: string[];
};

export type NewsSource = { id: string; name: string; kind: "rss" | "gdelt"; url: string };

export class NewsSourceError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "NewsSourceError";
  }
}
