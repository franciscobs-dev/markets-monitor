/**
 * Live video for the "Ao vivo" panel, embedded from YouTube.
 *
 * TV channels use the channel's live slot, so they keep working when the
 * stream's video changes; a channel that is not live at the moment shows
 * YouTube's own "offline" screen. Webcams are single 24/7 streams and can
 * disappear: replace the video id when one stops. Ids checked 2026-11-11.
 */

export type TvChannel = { id: string; name: string; channelId: string };

export const TV_CHANNELS: TvChannel[] = [
  { id: "bloomberg", name: "Bloomberg", channelId: "UCIALMKvObZNtJ6AmdCLP7Lg" },
  { id: "cnbc", name: "CNBC", channelId: "UCrp_UI8XtuYfpiqluWLD7Lw" },
  { id: "yahoo", name: "Yahoo Finance", channelId: "UCEAZeUIeJs0IjQiqTCdVSIg" },
  { id: "sky", name: "Sky News", channelId: "UCoMdktPbSTixAyNGwb-UYkQ" },
  { id: "euronews", name: "Euronews", channelId: "UCSrZ3UV4jOidv8ppoVuvW9Q" },
  { id: "dw", name: "DW", channelId: "UCknLrEdhRCp1aegoMqRaCZg" },
  { id: "france24", name: "France 24", channelId: "UCQfwfsi5VrQ8yKZ-UWmAEFg" },
  { id: "aljazeera", name: "Al Jazeera", channelId: "UCNye-wNBqNL5ZzHSJj3l8Bg" },
];

export const CAM_REGIONS = ["americas", "europe", "mea", "asia"] as const;
export type CamRegion = (typeof CAM_REGIONS)[number];

export type Webcam = { id: string; name: { pt: string; en: string }; region: CamRegion; videoId: string };

export const WEBCAMS: Webcam[] = [
  { id: "nyc", name: { pt: "Nova Iorque · Times Square", en: "New York · Times Square" }, region: "americas", videoId: "ZxCeWQ3Lcig" },
  { id: "dc", name: { pt: "Washington · Monumento", en: "Washington · Monument" }, region: "americas", videoId: "mG2gAWY_Guw" },
  { id: "london", name: { pt: "Londres · Abbey Road", en: "London · Abbey Road" }, region: "europe", videoId: "zMCea32gpmg" },
  { id: "istanbul", name: { pt: "Istambul · Bósforo", en: "Istanbul · Bosporus" }, region: "europe", videoId: "vfBMjDZm_PA" },
  { id: "jerusalem", name: { pt: "Jerusalém · Muro Ocidental", en: "Jerusalem · Western Wall" }, region: "mea", videoId: "77akujLn4k8" },
  { id: "tokyo", name: { pt: "Tóquio · Shibuya", en: "Tokyo · Shibuya" }, region: "asia", videoId: "5B4LmH4JbnY" },
  { id: "hongkong", name: { pt: "Hong Kong · Porto Vitória", en: "Hong Kong · Victoria Harbour" }, region: "asia", videoId: "XN-ArdUrqtc" },
  { id: "singapore", name: { pt: "Singapura · Centro", en: "Singapore · Downtown" }, region: "asia", videoId: "rQ3VvxadJeo" },
];

const PLAYER = "https://www.youtube.com/embed";
const COMMON = "autoplay=1&mute=1&playsinline=1&rel=0";

export const tvEmbedUrl = (c: TvChannel) => `${PLAYER}/live_stream?channel=${c.channelId}&${COMMON}`;
export const camEmbedUrl = (w: Webcam) => `${PLAYER}/${w.videoId}?${COMMON}`;
export const tvWatchUrl = (c: TvChannel) => `https://www.youtube.com/channel/${c.channelId}/live`;
export const camWatchUrl = (w: Webcam) => `https://www.youtube.com/watch?v=${w.videoId}`;
