"use client";

import { useEffect, useId, useRef, useState, type KeyboardEvent } from "react";
import { useT } from "@/i18n";
import type { PublicInstrument } from "@/lib/api/handlers";

const DEBOUNCE_MS = 250;
const MAX_RESULTS = 8;

/**
 * Search box over the instrument catalog, with a keyboard-navigable result
 * list. The caller decides what selecting a result does.
 */
export function InstrumentSearch({ label, placeholder, onSelect, className = "" }: {
  label: string;
  placeholder: string;
  onSelect: (instrument: PublicInstrument) => void;
  className?: string;
}) {
  const t = useT();
  const listId = useId();
  const [query, setQuery] = useState("");
  // Results remember the query they answer; they are shown only while that query is still in the box.
  const [found, setFound] = useState<{ query: string; items: PublicInstrument[] } | null>(null);
  const [active, setActive] = useState(-1);
  const latest = useRef(0);
  const q = query.trim();
  const results = found && q !== "" && found.query === q ? found.items : null;

  useEffect(() => {
    const request = ++latest.current;
    if (!q) return;
    const timer = setTimeout(async () => {
      try {
        const response = await fetch(`/api/instruments?q=${encodeURIComponent(q)}`);
        const body = response.ok ? ((await response.json()) as { instruments: PublicInstrument[] }) : { instruments: [] };
        // An answer to a query that has since changed is dropped.
        if (request !== latest.current) return;
        setFound({ query: q, items: body.instruments.slice(0, MAX_RESULTS) });
        setActive(-1);
      } catch {
        if (request === latest.current) setFound({ query: q, items: [] });
      }
    }, DEBOUNCE_MS);
    return () => clearTimeout(timer);
  }, [q]);

  const open = results !== null;
  const close = () => {
    latest.current += 1;
    setFound(null);
    setActive(-1);
  };
  const choose = (instrument: PublicInstrument) => {
    onSelect(instrument);
    setQuery("");
    close();
  };

  const onKeyDown = (event: KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") return close();
    if (!results || results.length === 0) return;
    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActive((i) => (i + 1) % results.length);
    } else if (event.key === "ArrowUp") {
      event.preventDefault();
      setActive((i) => (i <= 0 ? results.length - 1 : i - 1));
    } else if (event.key === "Enter") {
      event.preventDefault();
      choose(results[active >= 0 ? active : 0]);
    }
  };

  return (
    <div className={`relative ${className}`}>
      <input
        type="search" role="combobox" aria-label={label} aria-expanded={open} aria-controls={listId} aria-autocomplete="list"
        aria-activedescendant={active >= 0 ? `${listId}-${active}` : undefined}
        autoComplete="off" spellCheck={false} placeholder={placeholder} value={query}
        onChange={(e) => setQuery(e.target.value)} onKeyDown={onKeyDown} onBlur={close}
        className="w-full rounded-md border border-line bg-panel-2 px-3 py-1.5 text-text placeholder:text-muted"
      />
      {open && (
        <div className="absolute left-0 right-0 top-full z-20 mt-1 overflow-hidden rounded-md border border-line bg-panel shadow-lg">
          {results.length === 0 ? (
            <p className="px-3 py-2 text-muted" role="status">{t("search.noResults")}</p>
          ) : (
            <ul role="listbox" id={listId} aria-label={label}>
              {results.map((instrument, index) => (
                <li key={instrument.id} id={`${listId}-${index}`} role="option" aria-selected={index === active}
                  // mousedown, not click: the input's blur would close the list before a click lands.
                  onMouseDown={(e) => { e.preventDefault(); choose(instrument); }}
                  onMouseEnter={() => setActive(index)}
                  className={`flex cursor-pointer items-center justify-between gap-3 px-3 py-2 ${index === active ? "bg-panel-2" : ""}`}>
                  <span className="truncate">{instrument.name}</span>
                  <span className="shrink-0 text-xs text-muted">{t(`class.${instrument.assetClass}`)}</span>
                </li>
              ))}
            </ul>
          )}
        </div>
      )}
    </div>
  );
}
