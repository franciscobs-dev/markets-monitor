"use client";

import { useMemo, useState, type KeyboardEvent } from "react";
import { useLocale, useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";
import { ASSET_CLASSES, type AssetClass } from "@/lib/market/types";
import { COUNTRY_CODES, EDITIONS } from "@/lib/news/google";
import { REGIONS, type Region } from "@/lib/news/types";
import { FeedList } from "./FeedList";
import { NewsList } from "./NewsList";

const VIEWS = ["latest", "hot"] as const;
type View = (typeof VIEWS)[number];

/**
 * Latest and hottest market headlines, filterable by region and asset class,
 * or the news of any country in the world (its own outlets, in its language,
 * or English coverage about it).
 */
export function NewsPanel({ tall = false }: { tall?: boolean }) {
  const t = useT();
  const { locale } = useLocale();
  const [view, setView] = useState<View>("latest");
  const [region, setRegion] = useState<Region | "">("");
  const [assetClass, setAssetClass] = useState<AssetClass | "">("");
  const [country, setCountry] = useState("");
  const [mode, setMode] = useState<"local" | "about">("local");

  const countries = useMemo(() => {
    const names = new Intl.DisplayNames([locale], { type: "region" });
    const name = (iso: string) => {
      try {
        return names.of(iso) ?? iso;
      } catch {
        return iso;
      }
    };
    return COUNTRY_CODES.map((iso) => ({ iso, name: name(iso) })).sort((a, b) => a.name.localeCompare(b.name, locale));
  }, [locale]);

  const pickCountry = (iso: string) => {
    setCountry(iso);
    setMode(iso && EDITIONS[iso] ? "local" : "about");
  };

  const onKeyDown = (event: KeyboardEvent) => {
    const keys: Record<string, View> = {
      ArrowRight: view === "latest" ? "hot" : "latest",
      ArrowLeft: view === "latest" ? "hot" : "latest",
      Home: "latest",
      End: "hot",
    };
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    setView(next);
    document.getElementById(`news-tab-${next}`)?.focus();
  };

  const select = "rounded-md border border-line bg-panel-2 px-2 py-1 text-text";
  const height = tall ? "max-h-[calc(100dvh-16rem)] min-h-96" : "max-h-[28rem] min-h-40";

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-2">
        {country ? (
          <div role="group" aria-label={t("news.mode")} className="flex gap-1">
            {(["local", "about"] as const).map((m) => (
              <button key={m} type="button" aria-pressed={mode === m} onClick={() => setMode(m)} disabled={m === "local" && !EDITIONS[country]}
                className={`-mb-px border-b-2 px-3 py-2 disabled:opacity-40 ${mode === m ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}>
                {t(`news.mode.${m}` as MessageKey)}
              </button>
            ))}
          </div>
        ) : (
          <div role="tablist" aria-label={t("panel.news")} onKeyDown={onKeyDown} className="flex gap-1">
            {VIEWS.map((v) => (
              <button key={v} id={`news-tab-${v}`} type="button" role="tab" aria-selected={v === view} aria-controls="news-tabpanel"
                tabIndex={v === view ? 0 : -1} onClick={() => setView(v)}
                className={`-mb-px border-b-2 px-3 py-2 ${v === view ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}>
                {t(`news.tab.${v}`)}
              </button>
            ))}
          </div>
        )}
        <div className="flex flex-wrap items-center gap-2 py-1.5">
          <select aria-label={t("news.country")} value={country} onChange={(e) => pickCountry(e.target.value)} className={select}>
            <option value="">{t("news.country")}: {t("news.markets")}</option>
            {/* Server and browser may name a few regions differently ("Hong Kong" vs "Hong Kong, RAE da China"). */}
            {countries.map((c) => <option key={c.iso} value={c.iso} suppressHydrationWarning>{c.name}</option>)}
          </select>
          {!country && (
            <>
              <select aria-label={t("news.region")} value={region} onChange={(e) => setRegion(e.target.value as Region | "")} className={select}>
                <option value="">{t("news.region")}: {t("news.all")}</option>
                {REGIONS.map((r) => <option key={r} value={r}>{t(`region.${r}`)}</option>)}
              </select>
              <select aria-label={t("news.class")} value={assetClass} onChange={(e) => setAssetClass(e.target.value as AssetClass | "")} className={select}>
                <option value="">{t("news.class")}: {t("news.all")}</option>
                {ASSET_CLASSES.map((c) => <option key={c} value={c}>{t(`class.${c}`)}</option>)}
              </select>
            </>
          )}
        </div>
      </div>
      {country ? (
        <div className={`${height} overflow-y-auto`} aria-live="polite">
          <FeedList query={{ country, mode }} />
        </div>
      ) : (
        <div role="tabpanel" id="news-tabpanel" aria-labelledby={`news-tab-${view}`} tabIndex={0} className={`${height} overflow-y-auto`}>
          <NewsList view={view} region={region || undefined} assetClass={assetClass || undefined} />
        </div>
      )}
      <p className="border-t border-line px-3 py-1.5 text-xs text-muted">{country ? t("news.countryNote") : t("news.note")}</p>
    </div>
  );
}
