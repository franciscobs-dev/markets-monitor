"use client";

import { useState, type KeyboardEvent } from "react";
import { useLiveStatus } from "@/hooks/useLiveStatus";
import { useStoredJson } from "@/hooks/useStoredJson";
import { useLocale, useT } from "@/i18n";
import type { MessageKey } from "@/i18n/pt";
import type { LiveStatus } from "@/lib/api/live";
import {
  CAM_REGIONS, TV_CHANNELS, TV_REGIONS, WEBCAMS, camEmbedUrl, camWatchUrl, tvEmbedUrl, tvWatchUrl,
  type CamRegion, type TvChannel, type TvRegion,
} from "@/lib/live/channels";

const VIEWS = ["tv", "cams"] as const;
type View = (typeof VIEWS)[number];
const STORAGE_KEY = "mm.live.v2";
const GRID_SIZE = 4;

type Saved = { view: View; tv: string; cam: string; grid: boolean; slots: string[] };
const DEFAULTS: Saved = { view: "tv", tv: "bloomberg", cam: WEBCAMS[0].id, grid: false, slots: ["bloomberg", "sky", "aljazeera", "euronews"] };

const knownTv = (id: unknown): id is string => TV_CHANNELS.some((c) => c.id === id);

function parseSaved(value: unknown): Saved {
  const raw = (value ?? {}) as Partial<Saved>;
  const slots = Array.isArray(raw.slots) ? raw.slots.filter(knownTv).slice(0, GRID_SIZE) : [];
  return {
    view: VIEWS.includes(raw.view as View) ? (raw.view as View) : DEFAULTS.view,
    tv: knownTv(raw.tv) ? raw.tv : DEFAULTS.tv,
    cam: WEBCAMS.some((w) => w.id === raw.cam) ? raw.cam! : DEFAULTS.cam,
    grid: raw.grid === true,
    slots: slots.length ? slots : DEFAULTS.slots,
  };
}

const chip = (on: boolean) =>
  `inline-flex items-center gap-1.5 whitespace-nowrap rounded-md border px-2 py-1 text-xs ${on ? "border-accent bg-accent text-accent-text" : "border-line text-muted hover:text-text"}`;

function LiveDot({ status }: { status?: LiveStatus }) {
  const t = useT();
  if (!status) return null;
  return (
    <span title={status.live ? t("live.onAir") : t("live.offAir")} aria-hidden="true"
      className={`h-1.5 w-1.5 shrink-0 rounded-full ${status.live ? "bg-down" : "bg-muted/50"}`} />
  );
}

function Player({ src, title }: { src: string; title: string }) {
  return (
    <div className="relative aspect-video w-full overflow-hidden rounded-md border border-line bg-black">
      <iframe key={src} src={src} title={title} className="absolute inset-0 h-full w-full"
        allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen
        referrerPolicy="strict-origin-when-cross-origin" loading="lazy" />
    </div>
  );
}

/**
 * Live news channels from around the world and city webcams, embedded from
 * YouTube. One video, or four side by side; all start muted. A dot marks the
 * channels that are on air now.
 */
export function LivePanel({ large = false }: { large?: boolean }) {
  const t = useT();
  const { locale } = useLocale();
  const [state, save] = useStoredJson(STORAGE_KEY, parseSaved);
  const status = useLiveStatus();
  const channel = TV_CHANNELS.find((c) => c.id === state.tv) ?? TV_CHANNELS[0];
  const [tvRegion, setTvRegion] = useState<TvRegion | "">(channel.region);
  const [camRegion, setCamRegion] = useState<CamRegion | "">("");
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

  const pickTv = (c: TvChannel) => {
    if (!state.grid) return update({ tv: c.id });
    // In the grid a channel joins the four (the oldest leaves) or, if already there, leaves.
    const slots = state.slots.includes(c.id) ? state.slots.filter((id) => id !== c.id) : [...state.slots, c.id].slice(-GRID_SIZE);
    update({ slots: slots.length ? slots : [c.id] });
  };

  const channels = TV_CHANNELS.filter((c) => !tvRegion || c.region === tvRegion);
  const liveCount = Object.values(status).filter((s) => s.live).length;
  const cams = WEBCAMS.filter((w) => !camRegion || w.region === camRegion);
  const cam = WEBCAMS.find((w) => w.id === state.cam) ?? WEBCAMS[0];
  const tv = state.view === "tv";
  const gridChannels = state.slots.map((id) => TV_CHANNELS.find((c) => c.id === id)).filter((c): c is TvChannel => !!c);
  const videoOf = (c: TvChannel) => status[c.id]?.videoId ?? null;

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center justify-between gap-2 border-b border-line px-2">
        <div role="tablist" aria-label={t("panel.live")} onKeyDown={onKeyDown} className="flex gap-1">
          {VIEWS.map((v) => (
            <button key={v} id={`live-tab-${v}`} type="button" role="tab" aria-selected={v === state.view} aria-controls="live-tabpanel"
              tabIndex={v === state.view ? 0 : -1} onClick={() => update({ view: v })}
              className={`-mb-px border-b-2 px-3 py-2 ${v === state.view ? "border-accent text-text" : "border-transparent text-muted hover:text-text"}`}>
              {t(`live.tab.${v}` as MessageKey)}
            </button>
          ))}
        </div>
        {tv && (
          <div role="group" aria-label={t("live.layout")} className="flex overflow-hidden rounded-md border border-line text-xs">
            {[false, true].map((grid) => (
              <button key={String(grid)} type="button" aria-pressed={state.grid === grid} onClick={() => update({ grid })}
                className={`px-2 py-0.5 ${state.grid === grid ? "bg-accent text-accent-text" : "text-muted hover:text-text"}`}>
                {t(grid ? "live.layout.grid" : "live.layout.single")}
              </button>
            ))}
          </div>
        )}
      </div>

      <div role="tabpanel" id="live-tabpanel" aria-labelledby={`live-tab-${state.view}`} className="flex min-h-0 flex-1 flex-col gap-2 p-2">
        {tv ? (
          <>
            <div role="group" aria-label={t("news.region")} className="flex flex-wrap gap-1">
              <button type="button" aria-pressed={tvRegion === ""} onClick={() => setTvRegion("")} className={chip(tvRegion === "")}>
                {t("news.all")} <span className="num opacity-70">{TV_CHANNELS.length}</span>
              </button>
              {TV_REGIONS.map((r) => (
                <button key={r} type="button" aria-pressed={tvRegion === r} onClick={() => setTvRegion(r)} className={chip(tvRegion === r)}>
                  {t(`live.tvRegion.${r}` as MessageKey)}
                </button>
              ))}
            </div>
            <div role="group" aria-label={t("live.channel")} className={`flex flex-wrap gap-1 overflow-y-auto ${large ? "max-h-32" : "max-h-24"}`}>
              {channels.map((c) => {
                const on = state.grid ? state.slots.includes(c.id) : c.id === channel.id;
                return (
                  <button key={c.id} type="button" aria-pressed={on} onClick={() => pickTv(c)} className={chip(on)}>
                    <LiveDot status={status[c.id]} />
                    {c.name}
                    <span aria-hidden="true" className="text-[0.625rem] opacity-60">{c.lang}</span>
                  </button>
                );
              })}
            </div>
            {state.grid && <p className="text-xs text-muted">{t("live.gridHint")}</p>}
          </>
        ) : (
          <>
            <div role="group" aria-label={t("news.region")} className="flex flex-wrap gap-1">
              <button type="button" aria-pressed={camRegion === ""} onClick={() => setCamRegion("")} className={chip(camRegion === "")}>{t("news.all")}</button>
              {CAM_REGIONS.map((r) => (
                <button key={r} type="button" aria-pressed={camRegion === r} onClick={() => setCamRegion(r)} className={chip(camRegion === r)}>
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

        {tv && state.grid ? (
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {gridChannels.map((c) => <Player key={c.id} src={tvEmbedUrl(c, videoOf(c))} title={`${t("panel.live")}: ${c.name}`} />)}
          </div>
        ) : (
          <Player src={tv ? tvEmbedUrl(channel, videoOf(channel)) : camEmbedUrl(cam)} title={`${t("panel.live")}: ${tv ? channel.name : cam.name[locale]}`} />
        )}

        <p className="flex flex-wrap justify-between gap-2 text-xs text-muted">
          <span>{t("live.note")}{tv && liveCount > 0 ? ` ${liveCount} ${t("live.onAirCount")}` : ""}</span>
          {!(tv && state.grid) && (
            <a href={tv ? tvWatchUrl(channel, videoOf(channel)) : camWatchUrl(cam)} target="_blank" rel="noopener noreferrer" className="text-accent hover:underline">
              {t("live.openYoutube")}<span className="sr-only"> {t("news.newTab")}</span>
            </a>
          )}
        </p>
      </div>
    </div>
  );
}
