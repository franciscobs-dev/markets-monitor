"use client";

import { useState, type KeyboardEvent } from "react";
import { useT } from "@/i18n";
import { ASSET_CLASSES, type AssetClass } from "@/lib/market/types";
import { REGIONS, type Region } from "@/lib/news/types";
import { NewsList } from "./NewsList";

const VIEWS = ["latest", "hot"] as const;
type View = (typeof VIEWS)[number];

/** Latest and hottest headlines, filterable by region and asset class. */
export function NewsPanel() {
  const t = useT();
  const [view, setView] = useState<View>("latest");
  const [region, setRegion] = useState<Region | "">("");
  const [assetClass, setAssetClass] = useState<AssetClass | "">("");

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

  return (
    <div className="flex h-full flex-col">
      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-2">
        <div role="tablist" aria-label={t("panel.news")} onKeyDown={onKeyDown} className="flex gap-1">
          {VIEWS.map((v) => (
            <button key={v} id={`news-tab-${v}`} type="button" role="tab" aria-selected={v === view} aria-controls="news-tabpanel"
              tabIndex={v === view ? 0 : -1} onClick={() => setView(v)}
              className={`-mb-px border-b-2 px-3 py-2 ${v === view ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}>
              {t(`news.tab.${v}`)}
            </button>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-2 py-1.5">
          <select aria-label={t("news.region")} value={region} onChange={(e) => setRegion(e.target.value as Region | "")} className={select}>
            <option value="">{t("news.region")}: {t("news.all")}</option>
            {REGIONS.map((r) => <option key={r} value={r}>{t(`region.${r}`)}</option>)}
          </select>
          <select aria-label={t("news.class")} value={assetClass} onChange={(e) => setAssetClass(e.target.value as AssetClass | "")} className={select}>
            <option value="">{t("news.class")}: {t("news.all")}</option>
            {ASSET_CLASSES.map((c) => <option key={c} value={c}>{t(`class.${c}`)}</option>)}
          </select>
        </div>
      </div>
      <div role="tabpanel" id="news-tabpanel" aria-labelledby={`news-tab-${view}`} tabIndex={0} className="max-h-[28rem] min-h-40 overflow-y-auto">
        <NewsList view={view} region={region || undefined} assetClass={assetClass || undefined} />
      </div>
      <p className="border-t border-line px-3 py-1.5 text-xs text-muted">{t("news.note")}</p>
    </div>
  );
}
