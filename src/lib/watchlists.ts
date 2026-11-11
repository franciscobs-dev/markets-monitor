import type { PublicInstrument } from "./api/handlers";
import { createBrowserClient } from "./supabase/client";

export type WatchlistSummary = { id: string; name: string; position: number };

export const NAME_MAX = 40;

export class InvalidNameError extends Error {}

/** Trims a list name and checks its length (1 to 40 characters). */
export function validateName(name: string): string {
  const trimmed = name.trim();
  if (trimmed.length < 1 || trimmed.length > NAME_MAX) throw new InvalidNameError("invalid watchlist name");
  return trimmed;
}

// All calls use the browser client: row level security limits them to the signed-in user's rows.
const db = () => createBrowserClient();

function check<T>(result: { data: T; error: { message: string } | null }): T {
  if (result.error) throw new Error(result.error.message);
  return result.data;
}

export async function listWatchlists(): Promise<WatchlistSummary[]> {
  return check(await db().from("watchlists").select("id, name, position").order("position").order("name")) ?? [];
}

export async function listItems(watchlistId: string): Promise<PublicInstrument[]> {
  const rows = check(
    await db()
      .from("watchlist_items")
      .select("position, instruments (id, name, asset_class, country, currency, exchange)")
      .eq("watchlist_id", watchlistId)
      .order("position"),
  );
  return (rows ?? []).flatMap((row) => {
    const i = (Array.isArray(row.instruments) ? row.instruments[0] : row.instruments) as
      | { id: string; name: string; asset_class: PublicInstrument["assetClass"]; country: string | null; currency: string; exchange: string | null }
      | null;
    return i ? [{ id: i.id, name: i.name, assetClass: i.asset_class, country: i.country, currency: i.currency, exchange: i.exchange }] : [];
  });
}

/** Adds an instrument; adding one that is already in the list changes nothing. */
export async function addItem(watchlistId: string, instrumentId: string, position: number): Promise<void> {
  check(
    await db()
      .from("watchlist_items")
      .upsert({ watchlist_id: watchlistId, instrument_id: instrumentId, position }, { onConflict: "watchlist_id,instrument_id", ignoreDuplicates: true }),
  );
}

export async function removeItem(watchlistId: string, instrumentId: string): Promise<void> {
  check(await db().from("watchlist_items").delete().eq("watchlist_id", watchlistId).eq("instrument_id", instrumentId));
}

export async function createWatchlist(name: string): Promise<string> {
  const lists = await listWatchlists();
  const position = lists.reduce((max, l) => Math.max(max, l.position), -1) + 1;
  const row = check(await db().from("watchlists").insert({ name: validateName(name), position }).select("id").single());
  return row!.id;
}

export async function renameWatchlist(id: string, name: string): Promise<void> {
  check(await db().from("watchlists").update({ name: validateName(name) }).eq("id", id));
}

/** Deletes a list. The database refuses to delete a user's last list. */
export async function deleteWatchlist(id: string): Promise<void> {
  check(await db().from("watchlists").delete().eq("id", id));
}

/** The list the user last had open, stored with their layout preferences. */
export async function getSelectedListId(): Promise<string | null> {
  const row = check(await db().from("layouts").select("prefs").maybeSingle());
  const id = (row?.prefs as { watchlistId?: unknown } | undefined)?.watchlistId;
  return typeof id === "string" ? id : null;
}

export async function setSelectedListId(watchlistId: string): Promise<void> {
  check(await db().from("layouts").upsert({ prefs: { watchlistId } }, { onConflict: "user_id" }));
}
