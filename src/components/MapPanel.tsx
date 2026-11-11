"use client";

import dynamic from "next/dynamic";
import { useMemo, useState } from "react";
import { useLocale, useT } from "@/i18n";
import { useInstruments } from "@/hooks/useInstruments";
import { useQuotes } from "@/hooks/useQuotes";
import { formatAsOf, formatPct } from "@/lib/format";
import { buildCountryChanges, LEGEND_STEPS } from "@/lib/map/colors";
import type { Hover } from "./MapCanvas";
import { directionClass } from "./QuoteTable";
import { useTheme } from "./ThemeProvider";

function MapLoading() {
  const t = useT();
  return <p role="status" className="flex h-full items-center justify-center text-muted">{t("map.loading")}</p>;
}

// MapLibre needs the browser's WebGL, so it is loaded on the client only.
const MapCanvas = dynamic(() => import("./MapCanvas"), { ssr: false, loading: MapLoading });

/** World map coloured by the daily change of each country's main index, with a legend and a table equivalent. */
export function MapPanel() {
  const t = useT();
  const { locale } = useLocale();
  const { theme } = useTheme();
  const { instruments } = useInstruments();
  const indices = useMemo(() => instruments.filter((i) => i.assetClass === "index"), [instruments]);
  const { quotes } = useQuotes(indices);
  const changes = useMemo(() => buildCountryChanges(indices, quotes), [indices, quotes]);
  const [hover, setHover] = useState<Hover | null>(null);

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

  const hovered = hover?.iso ? changes[hover.iso] : undefined;
  const rows = Object.entries(changes).sort((a, b) => b[1].changePct - a[1].changePct);

  return (
    <div className="relative flex h-full min-h-72 flex-col overflow-hidden">
      <div className="relative min-h-0 flex-1">
        <MapCanvas changes={changes} themeKey={theme} onHover={setHover} />
        {hover && (
          <div role="tooltip" className="pointer-events-none absolute z-10 max-w-60 rounded-md border border-line bg-panel px-2.5 py-1.5 shadow-lg"
            style={{ left: hover.x + 12, top: hover.y + 12 }}>
            <p className="font-medium">{countryName(hover.iso, hover.fallbackName)}</p>
            {hovered ? (
              <p className="text-muted">
                {hovered.name}{" "}
                <span className={`num ${directionClass(hovered.changePct)}`}>{formatPct(hovered.changePct, locale)}</span>{" "}
                <time dateTime={hovered.asOf}>{formatAsOf(hovered.asOf, locale)}{hovered.stale ? ` · ${t("table.stale")}` : ""}</time>
              </p>
            ) : (
              <p className="text-muted">{t("map.noData")}</p>
            )}
          </div>
        )}
      </div>

      <div className="border-t border-line px-3 py-2">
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
        <p className="mt-1 text-xs text-muted">{t("map.note")}</p>
      </div>

      {/* The same data as a table, for screen readers and for countries too small to draw. */}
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
    </div>
  );
}
