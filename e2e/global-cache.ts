import { readFileSync } from "node:fs";
import { admin } from "./helpers";

const readLocalUrl = () =>
  readFileSync(".env.local", "utf8").match(/^NEXT_PUBLIC_SUPABASE_URL=(.*)$/m)?.[1] ?? "";

/**
 * The end-to-end run fills the quote cache and the news tables with made-up
 * values from the fake providers. The cache is emptied before the run, so real values cannot hide a
 * failure, and after it, so made-up values are never shown as real ones.
 */
export default async function clearMarketCache() {
  // The run writes made-up quotes and headlines: never against a shared database.
  const url = new URL(process.env.NEXT_PUBLIC_SUPABASE_URL ?? readLocalUrl());
  if (!["127.0.0.1", "localhost"].includes(url.hostname)) {
    throw new Error(`end-to-end tests only run against a local Supabase, not ${url.hostname}`);
  }
  for (const [table, column] of [["quote_cache", "instrument_id"], ["provider_usage", "provider"], ["news_items", "id"], ["news_sources", "source_id"]] as const) {
    const { error } = await admin.from(table).delete().neq(column, "");
    if (error) throw new Error(`could not clear ${table}: ${error.message}`);
  }
}
