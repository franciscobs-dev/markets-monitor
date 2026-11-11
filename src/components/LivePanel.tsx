"use client";

import { useState, type KeyboardEvent } from "react";
import { useStoredJson } from "@/hooks/useStoredJson";
import { useLocale, useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";
import {
  CAM_REGIONS, TV_CHANNELS, WEBCAMS, camEmbedUrl, camWatchUrl, tvEmbedUrl, tvWatchUrl, type CamRegion,
} from "@/lib/live/channels";

const VIEWS = ["tv", "cams"] as const;
type View = (typeof VIEWS)[number];
const STORAGE_KEY = "mm.live.v1";

type Saved = { view: View; tv: string; cam: string };
const DEFAULTS: Saved = { view: "tv", tv: TV_CHANNELS[0].id, cam: WEBCAMS[0].id };

function parseSaved(value: unknown): Saved {
  const raw = (value ?? {}) as Partial<Saved>;
  return {
    view: VIEWS.includes(raw.view as View) ? (raw.view as View) : DEFAULTS.view,
    tv: TV_CHANNELS.some((c) => c.id === raw.tv) ? raw.tv! : DEFAULTS.tv,
    cam: WEBCAMS.some((w) => w.id === raw.cam) ? raw.cam! : DEFAULTS.cam,
  };
}

const chip = (on: boolean) =>
  `whitespace-nowrap rounded-md border px-2 py-1 text-xs ${on ? "border-accent bg-accent text-accent-text" : "border-line text-muted hover:text-text"}`;

/** Live news channels and city webcams, embedded from YouTube. One video plays at a time, muted. */
export function LivePanel() {
  const t = useT();
  const { locale } = useLocale();
  const [state, save] = useStoredJson(STORAGE_KEY, parseSaved);
  const [region, setRegion] = useState<CamRegion | "">("");
  const update = (patch: Partial<Saved>) => save({ ...state, ...patch });

  const onKeyDown = (event: KeyboardEvent) => {
    const other: View = state.view === "tv" ? "cams" : "tv";
    const keys: Record<string, View> = { ArrowRight: other, ArrowLeft: other, Home: "tv", End: "cams" };
    const next = keys[event.key];
    if (!next) return;
    event.preventDefault();
    update({ view: next });
    document.getElementById(`live-tab-${next}`)?.focus();
  };

  const channel = TV_CHANNELS.find((c) => c.id === state.tv) ?? TV_CHANNELS[0];
  const cams = WEBCAMS.filter((w) => !region || w.region === region);
  const cam = WEBCAMS.find((w) => w.id === state.cam) ?? WEBCAMS[0];
  const tv = state.view === "tv";
  const src = tv ? tvEmbedUrl(channel) : camEmbedUrl(cam);
  const title = tv ? channel.name : cam.name[locale];

  return (
    <div className="flex h-full flex-col">
      <div role="tablist" aria-label={t("panel.live")} onKeyDown={onKeyDown} className="flex gap-1 border-b border-line px-2">
        {VIEWS.map((v) => (
          <button key={v} id={`live-tab-${v}`} type="button" role="tab" aria-selected={v === state.view} aria-controls="live-tabpanel"
            tabIndex={v === state.view ? 0 : -1} onClick={() => update({ view: v })}
            className={`-mb-px border-b-2 px-3 py-2 ${v === state.view ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}>
            {t(`live.tab.${v}` as MessageKey)}
          </button>
        ))}
      </div>

      <div role="tabpanel" id="live-tabpanel" aria-labelledby={`live-tab-${state.view}`} className="flex min-h-0 flex-1 flex-col gap-2 p-2">
        {tv ? (
          <div role="group" aria-label={t("live.channel")} className="flex flex-wrap gap-1">
            {TV_CHANNELS.map((c) => (
              <button key={c.id} type="button" aria-pressed={c.id === channel.id} onClick={() => update({ tv: c.id })} className={chip(c.id === channel.id)}>
                {c.name}
              </button>
            ))}
          </div>
        ) : (
          <>
            <div role="group" aria-label={t("news.region")} className="flex flex-wrap gap-1">
              <button type="button" aria-pressed={region === ""} onClick={() => setRegion("")} className={chip(region === "")}>{t("news.all")}</button>
              {CAM_REGIONS.map((r) => (
                <button key={r} type="button" aria-pressed={region === r} onClick={() => setRegion(r)} className={chip(region === r)}>
                  {t(`live.region.${r}` as MessageKey)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("live.camera")} className="flex flex-wrap gap-1">
              {cams.map((w) => (
                <button key={w.id} type="button" aria-pressed={w.id === cam.id} onClick={() => update({ cam: w.id })} className={chip(w.id === cam.id)}>
                  {w.name[locale]}
                </button>
              ))}
            </div>
          </>
        )}

        <div className="relative aspect-video w-full overflow-hidden rounded-md border border-line bg-black">
          <iframe key={src} src={src} title={`${t("panel.live")}: ${title}`} className="absolute inset-0 h-full w-full"
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
            referrerPolicy="strict-origin-when-cross-origin" loading="lazy" />
        </div>
        <p className="flex flex-wrap justify-between gap-2 text-xs text-muted">
          <span>{t("live.note")}</span>
          <a href={tv ? tvWatchUrl(channel) : camWatchUrl(cam)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
            {t("live.openYoutube")}<span className="sr-only"> {t("news.newTab")}</span>
          </a>
        </p>
      </div>
    </div>
  );
}
