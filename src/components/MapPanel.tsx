"use client";

import dynamic from "next/dynamic";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useLocale, useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";
import { useActivity } from "@/hooks/useActivity";
import { useCables } from "@/hooks/useCables";
import { useGeoEvents } from "@/hooks/useGeoEvents";
import { useInstruments } from "@/hooks/useInstruments";
import { useQuotes } from "@/hooks/useQuotes";
import { useStoredJson } from "@/hooks/useStoredJson";
import { formatAsOf, formatPct } from "@/lib/format";
import { CHOKEPOINTS, CONFLICTS, CONFLICTS_REVIEWED, WAR_ZONES } from "@/lib/geo/static";
import { MAP_LAYERS, TIME_RANGES, type GeoEvent, type MapLayer, type TimeRange } from "@/lib/geo/types";
import { buildCountryChanges, LEGEND_STEPS } from "@/lib/map/colors";
import type { Hover, Projection, Selection } from "./MapCanvas";
import { MapDetail } from "./MapDetail";
import { directionClass } from "./QuoteTable";
import { useTheme } from "./ThemeProvider";

function MapLoading() {
  const t = useT();
  return <p role="status" className="flex h-full items-center justify-center text-muted">{t("map.loading")}</p>;
}

// MapLibre needs the browser's WebGL, so it is loaded on the client only.
const MapCanvas = dynamic(() => import("./MapCanvas"), { ssr: false, loading: MapLoading });

const STORAGE_KEY = "mm.map.v2";
const DEFAULT_LAYERS: Record<MapLayer, boolean> = {
  performance: true, conflicts: true, chokepoints: false, cables: false, quakes: false, natural: false, fighting: true,
};
const SWATCH: Record<MapLayer, string> = {
  performance: "var(--map-u2)", conflicts: "var(--map-conflict)", chokepoints: "var(--map-choke)", cables: "#4aa3df",
  quakes: "var(--map-quake)", natural: "var(--map-natural)", fighting: "var(--map-fighting)",
};
const PROJECTIONS: Projection[] = ["globe", "mercator"];

type Saved = { layers: Record<MapLayer, boolean>; range: TimeRange; projection: Projection };

function parseSaved(value: unknown): Saved {
  const raw = (value ?? {}) as Partial<Saved>;
  const layers = { ...DEFAULT_LAYERS };
  for (const layer of MAP_LAYERS) if (typeof raw.layers?.[layer] === "boolean") layers[layer] = raw.layers[layer];
  const range = TIME_RANGES.includes(raw.range as TimeRange) ? (raw.range as TimeRange) : "7d";
  const projection = PROJECTIONS.includes(raw.projection as Projection) ? (raw.projection as Projection) : "globe";
  return { layers, range, projection };
}

/**
 * The world as a 3D globe or a flat map, coloured by the daily change of each
 * country's main index, with switchable overlays (wars, live fighting,
 * chokepoints, quakes, natural events). Clicking a country, a war or an event
 * opens a drawer with its details and news.
 */
export function MapPanel({ compact = false, fullscreen = false }: { compact?: boolean; fullscreen?: boolean }) {
  const t = useT();
  const { locale } = useLocale();
  const { theme } = useTheme();
  const { instruments } = useInstruments();
  const indices = useMemo(() => instruments.filter((i) => i.assetClass === "index"), [instruments]);
  const { quotes } = useQuotes(indices);
  const changes = useMemo(() => buildCountryChanges(indices, quotes), [indices, quotes]);
  // The tooltip keeps its own state, so the pointer moving re-renders only the tooltip, not this panel.
  const hoverListener = useRef<((hover: Hover | null) => void) | null>(null);
  const setHover = useCallback((hover: Hover | null) => hoverListener.current?.(hover), []);
  const [selection, setSelection] = useState<Selection | null>(null);
  // On a phone the open layer list would cover most of the globe: it starts closed there.
  const layersBox = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    if (layersBox.current && window.matchMedia("(max-width: 767px)").matches) layersBox.current.open = false;
  }, []);

  const [saved, save] = useStoredJson(STORAGE_KEY, parseSaved);
  const { layers, range, projection } = saved;
  const toggle = (layer: MapLayer) => save({ ...saved, layers: { ...layers, [layer]: !layers[layer] } });
  const pickRange = (next: TimeRange) => save({ ...saved, range: next });
  const pickProjection = (next: Projection) => save({ ...saved, projection: next });

  const activity = useActivity();
  const quakes = useGeoEvents("quakes", range, layers.quakes);
  const natural = useGeoEvents("natural", range, layers.natural);
  const fighting = useGeoEvents("fighting", range, layers.fighting && activity.configured !== false);
  const events = useMemo(
    () => [...(quakes.events ?? []), ...(natural.events ?? []), ...(fighting.events ?? [])],
    [quakes.events, natural.events, fighting.events],
  );
  const eventsById = useMemo(() => new Map(events.map((e) => [e.id, e])), [events]);
  const cables = useCables(layers.cables);

  const countryName = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    return (iso: string | null, fallback = "") => {
      try {
        return (iso && names.of(iso)) || fallback;
      } catch {
        return fallback;
      }
    };
  }, [locale]);

  const select = useCallback((next: Selection) => {
    setHover(null);
    setSelection(next);
  }, [setHover]);

  const live: Partial<Record<MapLayer, ReturnType<typeof useGeoEvents>>> = { quakes, natural, fighting };
  const status = (layer: MapLayer) => {
    if (layer === "fighting" && activity.configured === false) return <span className="text-muted">{t("map.layer.needsKey")}</span>;
    if (layer === "cables" && layers.cables) {
      if (cables.isLoading) return <span className="text-muted">…</span>;
      if (cables.error) return <span className="text-warn">{t("map.layer.unavailable")}</span>;
      return <span className="num text-muted">{cables.cables?.features.length ?? 0}</span>;
    }
    const s = live[layer];
    if (!s || !layers[layer]) return null;
    if (s.isLoading && !s.events) return <span className="text-muted">…</span>;
    if (s.error && !s.events) return <span className="text-warn">{t("map.layer.unavailable")}</span>;
    return <span className="num text-muted">{s.events?.length ?? 0}{s.stale ? ` · ${t("table.stale")}` : ""}</span>;
  };

  const anyLive = layers.quakes || layers.natural || layers.fighting;
  const rows = Object.entries(changes).sort((a, b) => b[1].changePct - a[1].changePct);
  const selectedIso = selection?.kind === "country" ? selection.iso : null;

  return (
    <div className={`relative flex h-full flex-col overflow-hidden ${fullscreen ? "" : "min-h-72"}`}>
      <div className="relative min-h-0 flex-1 bg-[var(--map-space)]">
        <MapCanvas changes={changes} themeKey={theme} locale={locale} layers={layers} events={events} cables={cables.cables} projection={projection}
          selectedIso={selectedIso} focus={selection} paused={selection !== null} onHover={setHover} onSelect={select} />

        <div className="absolute left-2 top-2 z-10 flex max-w-[calc(100%-4rem)] flex-col gap-2">
          <div className="flex flex-wrap gap-2">
            <div role="group" aria-label={t("map.projection")} className="flex w-fit overflow-hidden rounded-md border border-line bg-panel text-xs shadow">
              {PROJECTIONS.map((p) => (
                <button key={p} type="button" aria-pressed={p === projection} onClick={() => pickProjection(p)}
                  className={`px-2.5 py-1 ${p === projection ? "bg-accent text-accent-text" : "text-muted hover:text-text"}`}>
                  {t(`map.projection.${p}` as MessageKey)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("map.range")} className="flex w-fit overflow-hidden rounded-md border border-line bg-panel text-xs shadow">
              {TIME_RANGES.map((r) => (
                <button key={r} type="button" aria-pressed={r === range} disabled={!anyLive} onClick={() => pickRange(r)}
                  title={anyLive ? undefined : t("map.rangeHint")}
                  className={`num px-2.5 py-1 disabled:opacity-50 ${r === range ? "bg-accent text-accent-text" : "text-muted hover:text-text"}`}>
                  {t(`map.range.${r}` as MessageKey)}
                </button>
              ))}
            </div>
          </div>
          <details ref={layersBox} open={!compact} className="w-64 max-w-full rounded-md border border-line bg-panel/90 text-xs shadow backdrop-blur">
            <summary className="cursor-pointer px-2.5 py-1.5 font-semibold uppercase tracking-[0.12em] text-muted">{t("map.layers")}</summary>
            <fieldset className="flex flex-col gap-1 border-t border-line px-2.5 py-2">
              <legend className="sr-only">{t("map.layers")}</legend>
              {MAP_LAYERS.map((layer) => (
                <label key={layer} className="flex cursor-pointer items-center gap-2">
                  <input type="checkbox" checked={layers[layer]} onChange={() => toggle(layer)} className="accent-[var(--accent)]" />
                  <span aria-hidden="true" className={`h-2.5 w-2.5 shrink-0 ${layer === "fighting" ? "rounded-sm" : "rounded-full"}`} style={{ background: SWATCH[layer] }} />
                  <span className="flex-1 text-text">{t(`map.layer.${layer}` as MessageKey)}</span>
                  {status(layer)}
                </label>
              ))}
            </fieldset>
          </details>
        </div>

        {!selection && (
          <HoverTooltip listenerRef={hoverListener} conflictsOn={layers.conflicts} changes={changes} eventsById={eventsById} countryName={countryName} />
        )}

        {selection && (
          <MapDetail selection={selection} changes={changes} eventsById={eventsById} countryName={countryName}
            onClose={() => setSelection(null)} onSelect={select} />
        )}
      </div>

      <div className={fullscreen
        ? "pointer-events-none absolute inset-x-2 bottom-2 z-10 flex justify-start"
        : "border-t border-line px-3 py-2"}>
        <div className={fullscreen ? "pointer-events-auto max-w-[min(56rem,100%)] rounded-md border border-line bg-panel/85 px-3 py-1.5 shadow backdrop-blur" : ""}>
        {layers.performance && (
          <ul aria-label={t("map.legend")} className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-muted">
            <li className="font-medium text-text">{t("map.legend")}</li>
            {LEGEND_STEPS.map((step) => (
              <li key={step.color} className="flex items-center gap-1.5">
                <span aria-hidden="true" className="h-2.5 w-4 rounded-sm border border-line" style={{ background: `var(${step.color})` }} />
                <span className="num">{step.label}</span>
              </li>
            ))}
            <li className="flex items-center gap-1.5">
              <span aria-hidden="true" className="h-2.5 w-4 rounded-sm border border-line" style={{ background: "var(--map-none)" }} />
              {t("map.noData")}
            </li>
          </ul>
        )}
        {fullscreen ? (
          <details className="mt-0.5 text-xs text-muted">
            <summary className="cursor-pointer">{t("map.clickHint")} <span className="text-accent">{t("map.sources")}</span></summary>
            <p className="mt-1 max-w-3xl">
              {layers.performance && <>{t("map.note")} </>}
              {layers.conflicts && <>{t("map.conflictsNote")} {CONFLICTS_REVIEWED}. </>}
              {layers.fighting && activity.configured && <>{t("map.fightingNote")} </>}
              {layers.cables && <>{t("map.cablesNote")} </>}
              {(layers.quakes || layers.natural) && <>{t("map.liveNote")}</>}
            </p>
          </details>
        ) : (
          <p className="mt-1 text-xs text-muted">
            {t("map.clickHint")}{" "}
            {!compact && layers.performance && <>{t("map.note")} </>}
            {!compact && layers.conflicts && <>{t("map.conflictsNote")} {CONFLICTS_REVIEWED}. </>}
            {!compact && layers.fighting && activity.configured && <>{t("map.fightingNote")} </>}
            {layers.cables && <>{t("map.cablesNote")} </>}
            {!compact && (layers.quakes || layers.natural) && <>{t("map.liveNote")}</>}
          </p>
        )}
        </div>
      </div>

      {/* The same data as tables, for screen readers and for countries too small to draw. */}
      <table className="sr-only-table">
        <caption>{t("map.tableCaption")}</caption>
        <thead>
          <tr><th scope="col">{t("map.country")}</th><th scope="col">{t("map.index")}</th><th scope="col">{t("table.changePct")}</th></tr>
        </thead>
        <tbody>
          {rows.map(([iso, change]) => (
            <tr key={iso}>
              <th scope="row">{countryName(iso, iso)}</th>
              <td>{change.name}</td>
              <td>{formatPct(change.changePct, locale)}{change.stale ? ` (${t("table.stale")})` : ""}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {layers.conflicts && (
        <table className="sr-only-table">
          <caption>{t("map.warsCaption")}</caption>
          <tbody>
            {WAR_ZONES.map((w) => (
              <tr key={w.id}><th scope="row">{w.name[locale]}</th><td>{w.summary[locale]}</td></tr>
            ))}
          </tbody>
        </table>
      )}
      {events.length > 0 && (
        <table className="sr-only-table">
          <caption>{t("map.eventsCaption")}</caption>
          <tbody>
            {events.map((e) => (
              <tr key={e.id}><th scope="row"><a href={e.url} target="_blank" rel="noopener noreferrer">{e.title}</a></th><td>{formatAsOf(e.at, locale)}</td></tr>
            ))}
          </tbody>
        </table>
      )}
    </div>
  );
}

/** The tooltip under the pointer. It owns the hover state, which changes on almost every frame while the pointer moves. */
function HoverTooltip({ listenerRef, ...rest }: {
  listenerRef: React.RefObject<((hover: Hover | null) => void) | null>;
  conflictsOn: boolean;
  changes: ReturnType<typeof buildCountryChanges>;
  eventsById: Map<string, GeoEvent>;
  countryName: (iso: string | null, fallback?: string) => string;
}) {
  const [hover, setHover] = useState<Hover | null>(null);
  useEffect(() => {
    listenerRef.current = setHover;
    return () => {
      listenerRef.current = null;
    };
  }, [listenerRef]);
  if (!hover) return null;
  return (
    <div role="tooltip" className="pointer-events-none absolute z-20 max-w-64 rounded-md border border-line bg-panel px-2.5 py-1.5 shadow-lg"
      style={{ transform: `translate(${hover.x + 12}px, ${hover.y + 12}px)`, left: 0, top: 0 }}>
      <HoverBody hover={hover} {...rest} />
    </div>
  );
}

function HoverBody({ hover, changes, eventsById, countryName, conflictsOn }: {
  hover: Hover;
  conflictsOn: boolean;
  changes: ReturnType<typeof buildCountryChanges>;
  eventsById: Map<string, GeoEvent>;
  countryName: (iso: string | null, fallback?: string) => string;
}) {
  const t = useT();
  const { locale } = useLocale();

  if (hover.kind === "chokepoint") {
    const c = CHOKEPOINTS.find((p) => p.id === hover.id);
    if (!c) return null;
    return (
      <>
        <p className="font-medium">{c.name[locale]}</p>
        <p className="text-muted">{c.note[locale]}</p>
      </>
    );
  }
  if (hover.kind === "cable") {
    return (
      <>
        <p className="font-medium">{hover.name}</p>
        <p className="text-muted">{t("map.cable")}</p>
        <p className="text-xs text-muted">{t("map.clickForDetail")}</p>
      </>
    );
  }
  if (hover.kind === "war") {
    const w = WAR_ZONES.find((z) => z.id === hover.id);
    if (!w) return null;
    return (
      <>
        <p className="font-medium">{w.name[locale]}</p>
        <p className="text-down">{t(`map.conflict.${w.level}` as MessageKey)}</p>
        <p className="text-xs text-muted">{t("map.clickForDetail")}</p>
      </>
    );
  }
  if (hover.kind === "event") {
    const e = eventsById.get(hover.id);
    if (!e) return null;
    return (
      <>
        <p className="font-medium">{e.title}</p>
        <p className="text-muted">
          {e.category ? `${t(`map.category.${e.category}` as MessageKey)} · ` : ""}
          {e.place ? `${e.place} · ` : ""}
          <time dateTime={e.at}>{formatAsOf(e.at, locale)}</time>
        </p>
        <p className="text-xs text-muted">{t("map.clickForDetail")}</p>
      </>
    );
  }
  const hovered = hover.iso ? changes[hover.iso] : undefined;
  const conflict = conflictsOn ? CONFLICTS.find((c) => c.iso === hover.iso) : undefined;
  return (
    <>
      <p className="font-medium">{countryName(hover.iso, hover.fallbackName)}</p>
      {conflict && <p className="text-down">{t(`map.conflict.${conflict.level}` as MessageKey)}</p>}
      {hovered ? (
        <p className="text-muted">
          {hovered.name}{" "}
          <span className={`num ${directionClass(hovered.changePct)}`}>{formatPct(hovered.changePct, locale)}</span>{" "}
          <time dateTime={hovered.asOf}>{formatAsOf(hovered.asOf, locale)}{hovered.stale ? ` · ${t("table.stale")}` : ""}</time>
        </p>
      ) : (
        <p className="text-muted">{t("map.noData")}</p>
      )}
      <p className="text-xs text-muted">{t("map.clickForNews")}</p>
    </>
  );
}
