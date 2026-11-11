"use client";

import { useEffect, useState } from "react";
import { useT } from "@/i18n";
import { useWatchlistItems, useWatchlists } from "@/hooks/useWatchlists";
import type { PublicInstrument } from "@/lib/api/handlers";
import { addItem, getSelectedListId, removeItem, setSelectedListId } from "@/lib/watchlists";
import { InstrumentSearch } from "./InstrumentSearch";
import { QuoteTable } from "./QuoteTable";

/** The user's watchlists: pick a list, add instruments by search, remove them from the table. */
export function Watchlist() {
  const t = useT();
  const lists = useWatchlists();
  const [chosen, setChosen] = useState<string | null>(null);
  const [failed, setFailed] = useState(false);

  // Restore the list that was open last time.
  useEffect(() => {
    // A choice the user has already made wins over the saved one, which may arrive later.
    getSelectedListId().then((saved) => setChosen((current) => current ?? saved)).catch(() => {});
  }, []);

  const listId = lists.data?.some((l) => l.id === chosen) ? chosen : (lists.data?.[0]?.id ?? null);
  const items = useWatchlistItems(listId);
  const current = items.data ?? [];

  /** Shows `next` at once, runs `save`, and restores the server's list if saving fails. */
  async function change(next: PublicInstrument[], save: () => Promise<void>) {
    setFailed(false);
    try {
      await items.mutate(async () => { await save(); return next; }, { optimisticData: next, rollbackOnError: true, revalidate: true });
    } catch {
      setFailed(true);
    }
  }

  const add = (instrument: PublicInstrument) => {
    if (!listId || current.some((i) => i.id === instrument.id)) return;
    void change([...current, instrument], () => addItem(listId, instrument.id, current.length));
  };
  const remove = (id: string) => {
    if (!listId) return;
    void change(current.filter((i) => i.id !== id), () => removeItem(listId, id));
  };
  const select = (id: string) => {
    setChosen(id);
    setFailed(false);
    setSelectedListId(id).catch(() => {});
  };

  if (lists.error) return <p role="alert" className="p-3 text-down">{t("watchlist.loadError")}</p>;

  return (
    <div>
      <div className="flex flex-wrap items-center gap-2 border-b border-line p-2">
        <select aria-label={t("watchlist.select")} value={listId ?? ""} onChange={(e) => select(e.target.value)}
          className="max-w-40 rounded-md border border-line bg-panel-2 px-2 py-1.5 text-text">
          {(lists.data ?? []).map((list) => <option key={list.id} value={list.id}>{list.name}</option>)}
        </select>
        <InstrumentSearch label={t("watchlist.add")} placeholder={t("search.placeholder")} onSelect={add} className="min-w-40 flex-1" />
      </div>
      <p role="alert" className={failed ? "px-3 py-2 text-down" : "sr-only"}>{failed ? t("watchlist.error") : ""}</p>
      {items.data && current.length === 0 ? (
        <p className="px-3 py-6 text-muted">{t("watchlist.empty")}</p>
      ) : (
        <QuoteTable instruments={current} onRemove={remove} />
      )}
    </div>
  );
}
