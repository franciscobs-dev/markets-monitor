"use client";

import { useState, type FormEvent } from "react";
import { useT } from "@/i18n";
import { useWatchlists } from "@/hooks/useWatchlists";
import type { MessageKey } from "@/i18n/pt";
import { createWatchlist, deleteWatchlist, InvalidNameError, NAME_MAX, renameWatchlist, validateName, type WatchlistSummary } from "@/lib/watchlists";

/** Create, rename and delete watchlists. The last remaining list cannot be deleted. */
export function WatchlistManager() {
  const t = useT();
  const lists = useWatchlists();
  const [newName, setNewName] = useState("");
  const [drafts, setDrafts] = useState<Record<string, string>>({});
  const [message, setMessage] = useState<MessageKey | null>(null);

  const all = lists.data ?? [];
  const onlyOne = all.length <= 1;

  /** Runs a change; a bad name or a failed save is reported, and the lists are reloaded either way. */
  async function run(action: () => Promise<unknown>) {
    setMessage(null);
    try {
      await action();
      return true;
    } catch (error) {
      setMessage(error instanceof InvalidNameError ? "watchlist.nameInvalid" : "watchlist.error");
      return false;
    } finally {
      await lists.mutate();
    }
  }

  async function create(event: FormEvent) {
    event.preventDefault();
    if (await run(async () => createWatchlist(validateName(newName)))) setNewName("");
  }

  async function rename(list: WatchlistSummary) {
    const draft = drafts[list.id];
    if (draft === undefined) return;
    if (await run(async () => renameWatchlist(list.id, validateName(draft)))) {
      setDrafts((current) => {
        const rest = { ...current };
        delete rest[list.id];
        return rest;
      });
    }
  }

  const field = "min-w-0 flex-1 rounded-md border border-line bg-panel-2 px-3 py-1.5 text-text";
  const button = "rounded-md border border-line px-3 py-1.5 hover:bg-panel-2 disabled:cursor-not-allowed disabled:opacity-50";

  return (
    <div>
      <ul className="flex flex-col gap-2">
        {all.map((list) => (
          <li key={list.id} className="flex flex-wrap items-center gap-2">
            <input aria-label={`${t("watchlist.nameLabel")}: ${list.name}`} maxLength={NAME_MAX + 20} className={field}
              value={drafts[list.id] ?? list.name} onChange={(e) => setDrafts((d) => ({ ...d, [list.id]: e.target.value }))} />
            <button type="button" className={button} aria-label={`${t("watchlist.save")} ${list.name}`}
              disabled={drafts[list.id] === undefined || drafts[list.id] === list.name} onClick={() => rename(list)}>
              {t("watchlist.save")}
            </button>
            <button type="button" className={`${button} text-down`} aria-label={`${t("watchlist.delete")} ${list.name}`}
              disabled={onlyOne} onClick={() => run(() => deleteWatchlist(list.id))}>
              {t("watchlist.delete")}
            </button>
          </li>
        ))}
      </ul>
      {onlyOne && lists.data && <p className="mt-2 text-xs text-muted">{t("watchlist.deleteLast")}</p>}

      <form onSubmit={create} className="mt-4 flex flex-wrap items-center gap-2" noValidate>
        <input aria-label={t("watchlist.new")} placeholder={t("watchlist.new")} className={field}
          value={newName} onChange={(e) => setNewName(e.target.value)} />
        <button type="submit" className={`${button} bg-accent text-accent-text hover:bg-accent`}>{t("watchlist.create")}</button>
      </form>
      <p role="alert" className="mt-2 min-h-5 text-down">{message ? t(message) : ""}</p>
    </div>
  );
}
