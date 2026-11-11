"use client";

import { useState } from "react";
import { useLocale, useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";
import { useActivity } from "@/hooks/useActivity";
import { formatAsOf, formatPct } from "@/lib/format";
import { CONFLICTS, WAR_ZONES } from "@/lib/geo/static";
import type { GeoEvent } from "@/lib/geo/types";
import type { CountryChange } from "@/lib/map/colors";
import { cablePageUrl } from "@/lib/geo/cables";
import { EDITIONS } from "@/lib/news/google";
import { safeUrl } from "@/lib/news/text";
import { FeedList } from "./FeedList";
import type { Selection } from "./MapCanvas";
import { directionClass } from "./QuoteTable";

/**
 * The drawer that opens when something on the map is clicked: a country (its
 * market, conflict status, the day's GDELT activity and local news), a war
 * (summary and its news) or a live event (what, where, source).
 */
export function MapDetail({ selection, changes, eventsById, countryName, onClose, onSelect }: {
  selection: Selection;
  changes: Record<string, CountryChange>;
  eventsById: Map<string, GeoEvent>;
  countryName: (iso: string | null, fallback?: string) => string;
  onClose: () => void;
  onSelect: (selection: Selection) => void;
}) {
  const t = useT();
  return (
    <aside aria-label={t("map.detail")}
      className="absolute inset-y-2 right-2 z-30 flex w-[min(24rem,calc(100%-1rem))] flex-col overflow-hidden rounded-lg border border-line bg-panel/95 shadow-xl backdrop-blur">
      <div className="flex justify-end border-b border-line px-1 py-1">
        <button type="button" onClick={onClose} aria-label={t("map.close")}
          className="rounded-md px-2 py-1 text-muted hover:bg-panel-2 hover:text-text">✕</button>
      </div>
      <div className="min-h-0 flex-1 overflow-y-auto">
        {selection.kind === "country" && (
          <CountryDetail iso={selection.iso} name={countryName(selection.iso, selection.fallbackName)} change={changes[selection.iso]} onSelect={onSelect} />
        )}
        {selection.kind === "war" && <WarDetail id={selection.id} countryName={countryName} onSelect={onSelect} />}
        {selection.kind === "event" && <EventDetail event={eventsById.get(selection.id)} />}
        {selection.kind === "cable" && <CableDetail id={selection.id} name={selection.name} />}
      </div>
    </aside>
  );
}

function Heading({ title, subtitle }: { title: string; subtitle?: React.ReactNode }) {
  return (
    <div className="px-3 pb-2 pt-3">
      <h3 className="text-base font-semibold text-text">{title}</h3>
      {subtitle && <div className="mt-0.5 text-xs text-muted">{subtitle}</div>}
    </div>
  );
}

const sectionTitle = "px-3 pb-1 pt-3 text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-muted";

function CountryDetail({ iso, name, change, onSelect }: { iso: string; name: string; change?: CountryChange; onSelect: (s: Selection) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const [mode, setMode] = useState<"local" | "about">(EDITIONS[iso] ? "local" : "about");
  const activity = useActivity();
  const today = activity.countries?.[iso];
  const conflict = CONFLICTS.find((c) => c.iso === iso);
  const wars = WAR_ZONES.filter((w) => w.countries.includes(iso));

  return (
    <>
      <Heading title={name} subtitle={change ? (
        <>{change.name}{" "}<span className={`num ${directionClass(change.changePct)}`}>{formatPct(change.changePct, locale)}</span></>
      ) : undefined} />

      {conflict && (
        <div className="mx-3 mb-2 rounded-md border border-down/40 bg-down/10 px-2.5 py-2 text-xs">
          <p className="font-medium text-down">{t(`map.conflict.${conflict.level}` as MessageKey)}</p>
          {wars.map((w) => (
            <button key={w.id} type="button" onClick={() => onSelect({ kind: "war", id: w.id })} className="mt-1 block text-left text-accent hover:underline">
              {w.name[locale]} →
            </button>
          ))}
        </div>
      )}

      {activity.configured && (
        <>
          <p className={sectionTitle}>{t("map.activity")}</p>
          {today ? (
            <div className="px-3 text-sm">
              <p className="text-muted">
                <span className="num font-medium text-text">{today.events}</span> {t("map.activity.events")} ·{" "}
                <span className="num font-medium text-text">{today.stories}</span> {t("map.activity.stories")}
              </p>
              {today.top.length > 0 && (
                <ul className="mt-1.5 list-disc space-y-1 pl-4 text-text">
                  {today.top.map((e) => <li key={e.title}>{e.title}</li>)}
                </ul>
              )}
            </div>
          ) : (
            <p className="px-3 text-sm text-muted">{activity.isLoading ? "…" : t("map.activity.none")}</p>
          )}
        </>
      )}

      <div className="mt-3 flex items-center justify-between gap-2 border-y border-line px-3 py-1.5">
        <p className="text-[0.6875rem] font-semibold uppercase tracking-[0.12em] text-muted">{t("panel.news")}</p>
        <div role="group" aria-label={t("news.mode")} className="flex overflow-hidden rounded-md border border-line text-xs">
          {(["local", "about"] as const).map((m) => (
            <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} disabled={m === "local" && !EDITIONS[iso]}
              className={`px-2 py-0.5 disabled:opacity-40 ${mode === m ? "bg-accent text-accent-text" : "text-muted hover:text-text"}`}>
              {t(`news.mode.${m}` as MessageKey)}
            </button>
          ))}
        </div>
      </div>
      <FeedList query={{ country: iso, mode }} limit={15} dense />
    </>
  );
}

function WarDetail({ id, countryName, onSelect }: { id: string; countryName: (iso: string | null, fallback?: string) => string; onSelect: (s: Selection) => void }) {
  const t = useT();
  const { locale } = useLocale();
  const zone = WAR_ZONES.find((w) => w.id === id);
  if (!zone) return null;
  return (
    <>
      <Heading title={zone.name[locale]} subtitle={
        <><span className="text-down">{t(`map.conflict.${zone.level}` as MessageKey)}</span> · {t("map.since")} {zone.since}</>
      } />
      <p className="px-3 text-sm leading-relaxed text-text">{zone.summary[locale]}</p>
      <div className="flex flex-wrap gap-1 px-3 pt-2">
        {zone.countries.map((iso) => (
          <button key={iso} type="button" onClick={() => onSelect({ kind: "country", iso, fallbackName: iso })}
            className="rounded-md border border-line px-2 py-0.5 text-xs text-muted hover:text-text">
            {countryName(iso, iso)} →
          </button>
        ))}
      </div>
      <p className={`${sectionTitle} mt-2 border-t border-line`}>{t("map.warNews")}</p>
      <FeedList query={{ conflict: zone.id }} limit={15} dense />
    </>
  );
}

function CableDetail({ id, name }: { id: string; name: string }) {
  const t = useT();
  return (
    <>
      <Heading title={name} subtitle={t("map.cable")} />
      <p className="px-3 text-sm text-muted">{t("map.cableAbout")}</p>
      <p className="px-3 pt-3">
        <a href={cablePageUrl(id)} target="_blank" rel="noopener noreferrer" className="text-sm text-accent hover:underline">
          {t("map.cableOpen")}<span className="sr-only"> {t("news.newTab")}</span>
        </a>
      </p>
      <p className={`${sectionTitle} mt-3 border-t border-line`}>{t("map.warNews")}</p>
      <FeedList query={{ cable: id }} limit={10} dense />
    </>
  );
}

function EventDetail({ event }: { event?: GeoEvent }) {
  const t = useT();
  const { locale } = useLocale();
  if (!event) return <p className="px-3 py-6 text-muted">{t("map.noData")}</p>;
  const href = safeUrl(event.url);
  return (
    <>
      <Heading title={event.title} subtitle={
        <>
          {event.category ? `${t(`map.category.${event.category}` as MessageKey)} · ` : ""}
          {event.place ? `${event.place} · ` : ""}
          <time dateTime={event.at}>{formatAsOf(event.at, locale)}</time>
        </>
      } />
      {event.fatalities ? <p className="px-3 text-sm text-down">{t("map.fatalities")}: <span className="num">{event.fatalities}</span></p> : null}
      {href && (
        <p className="px-3 pt-3">
          <a href={href} target="_blank" rel="noopener noreferrer" className="text-sm text-accent hover:underline">
            {t("map.openSource")}<span className="sr-only"> {t("news.newTab")}</span>
          </a>
        </p>
      )}
    </>
  );
}
