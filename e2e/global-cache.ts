import { admin } from "./helpers";

/**
 * The end-to-end run fills the quote cache with made-up values from the fake
 * provider. The cache is emptied before the run, so real values cannot hide a
 * failure, and after it, so made-up values are never shown as real ones.
 */
export default async function clearMarketCache() {
  for (const [table, column] of [["quote_cache", "instrument_id"], ["provider_usage", "provider"]] as const) {
    const { error } = await admin.from(table).delete().neq(column, "");
    if (error) throw new Error(`could not clear ${table}: ${error.message}`);
  }
}
