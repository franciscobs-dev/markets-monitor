/**
 * Live video for the "Ao vivo" panel, embedded from YouTube.
 *
 * TV channels are listed by channel id. The server (/api/live) looks up each
 * channel's current live video every few minutes, so the player opens the
 * stream directly; when that lookup is unavailable the channel's live slot is
 * embedded instead. Channel ids checked with real requests on 2026-11-11, all
 * live at the time except CNBC (business hours only).
 */

export const TV_REGIONS = ["world", "business", "americas", "latam", "europe", "mea", "asia"] as const;
export type TvRegion = (typeof TV_REGIONS)[number];

export type TvChannel = { id: string; name: string; channelId: string; region: TvRegion; lang: string };

const c = (id: string, name: string, channelId: string, region: TvRegion, lang: string): TvChannel => ({ id, name, channelId, region, lang });

export const TV_CHANNELS: TvChannel[] = [
  // International, in English
  c("sky", "Sky News", "UCoMdktPbSTixAyNGwb-UYkQ", "world", "EN"),
  c("dw", "DW News", "UCknLrEdhRCp1aegoMqRaCZg", "world", "EN"),
  c("france24", "France 24", "UCQfwfsi5VrQ8yKZ-UWmAEFg", "world", "EN"),
  c("aljazeera", "Al Jazeera", "UCNye-wNBqNL5ZzHSJj3l8Bg", "world", "EN"),
  c("euronews", "Euronews", "UCSrZ3UV4jOidv8ppoVuvW9Q", "world", "EN"),
  c("reuters", "Reuters", "UChqUTb7kYRX8-EiaN3XFrSQ", "world", "EN"),
  c("ap", "Associated Press", "UC52X5wxOL_s5yw0dQk7NtgA", "world", "EN"),
  c("trtworld", "TRT World", "UC7fWeaHhqgM4Ry-RMpM2YYw", "world", "EN"),
  c("cgtn", "CGTN", "UCgrNz-aDmcr2uuto8_DL2jg", "world", "EN"),
  c("wion", "WION", "UC_gUM8rL-Lrg6O3adPW9K1g", "world", "EN"),
  c("i24", "i24NEWS", "UCvHDpsWKADrDia0c99X37vg", "world", "EN"),
  c("africanews", "Africanews", "UC1_E8NeF5QHY2dtdLRBCCLA", "world", "EN"),
  // Business
  c("bloomberg", "Bloomberg", "UCIALMKvObZNtJ6AmdCLP7Lg", "business", "EN"),
  c("yahoo", "Yahoo Finance", "UCEAZeUIeJs0IjQiqTCdVSIg", "business", "EN"),
  c("cnbc", "CNBC", "UCrp_UI8XtuYfpiqluWLD7Lw", "business", "EN"),
  // United States and Canada
  c("abc", "ABC News", "UCBi2mrWuNuyYy4gbM6fU18Q", "americas", "EN"),
  c("nbc", "NBC News", "UCeY0bbntWzzVIaj2z3QigXg", "americas", "EN"),
  c("cbs", "CBS News", "UC8p1vwvWtl6T73JiExfWs1g", "americas", "EN"),
  c("cnn", "CNN", "UCupvZG-5ko_eiXAupbDfxWw", "americas", "EN"),
  c("newsmax", "Newsmax", "UCx6h-dWzJ5NpAlja1YsApdg", "americas", "EN"),
  c("globalnews", "Global News", "UChLtXXpo4Ge1ReTEboVvTDg", "americas", "EN"),
  c("cbc", "CBC News", "UCuFFtHWoLl5fauMMD5Ww2jA", "americas", "EN"),
  c("ctv", "CTV News", "UCi7Zk9baY1tvdlgxIML8MXg", "americas", "EN"),
  // Latin America
  c("cnnbrasil", "CNN Brasil", "UCvdwhh_fDyWccR42-rReZLw", "latam", "PT"),
  c("jovempan", "Jovem Pan News", "UCP391YRAjSOdM_bwievgaZA", "latam", "PT"),
  c("band", "Band Jornalismo", "UCoa-D_VfMkFrCYodrOC9-mA", "latam", "PT"),
  c("cnnee", "CNN en Español", "UC_lEiu6917IJz03TnntWUaQ", "latam", "ES"),
  c("milenio", "Milenio", "UCFxHplbcoJK9m70c4VyTIxg", "latam", "ES"),
  c("tn", "Todo Noticias", "UCj6PcyLvpnIRT_2W_mwa9Aw", "latam", "ES"),
  c("caracol", "Noticias Caracol", "UC2Xq2PK-got3Rtz9ZJ32hLQ", "latam", "ES"),
  // Europe
  c("euronewspt", "Euronews Português", "UCUmEPYxmnyQDeRUcFkslmQw", "europe", "PT"),
  c("euronewses", "Euronews Español", "UCyoGb3SMlTlB8CLGVH4c8Rw", "europe", "ES"),
  c("rtve", "RTVE Noticias", "UC7QZIf0dta-XPXsp9Hv4dTw", "europe", "ES"),
  c("france24fr", "France 24 (FR)", "UCCCPCZNChQdGa9EkATeye4g", "europe", "FR"),
  c("franceinfo", "franceinfo", "UCO6K_kkdP-lnSCiO3tPx7WA", "europe", "FR"),
  c("bfmtv", "BFMTV", "UCXwDLMDV86ldKoFVc_g8P0g", "europe", "FR"),
  c("euronewsfr", "Euronews Français", "UCW2QcKZiU8aUGg4yxCIditg", "europe", "FR"),
  c("euronewsde", "Euronews Deutsch", "UCACdxU3VrJIJc7ujxtHWs1w", "europe", "DE"),
  c("euronewsit", "Euronews Italiano", "UC1mX9vuLOYf8fhaXS_KcDRg", "europe", "IT"),
  c("skytg24", "Sky TG24", "UCz6E3lF72mb6uoJ-mOlNo2A", "europe", "IT"),
  c("tvpinfo", "TVP Info", "UCzQZbOb86WvhOPoR7jgAfsA", "europe", "PL"),
  c("espreso", "Espreso TV", "UCMEiyV8N2J93GdPNltPYM6w", "europe", "UK"),
  c("tsn", "ТСН", "UCXoJ8kY9zpLBEz-8saaT3ew", "europe", "UK"),
  c("euronewsru", "Euronews Русский", "UCFzJjgVicCtFxJ5B0P_ei8A", "europe", "RU"),
  // Middle East and Africa
  c("aljazeeraar", "Al Jazeera Arabic", "UCfiwzLy-8yKzIbsmZTzxDgw", "mea", "AR"),
  c("alarabiya", "Al Arabiya", "UCahpxixMCwoANAftn6IxkTg", "mea", "AR"),
  c("skynewsarabia", "Sky News Arabia", "UCIJXOvggjKtCagMfxvcCzAA", "mea", "AR"),
  c("alhadath", "Al Hadath", "UCrj5BGAhtWxDfqbza9T9hqA", "mea", "AR"),
  c("trthaber", "TRT Haber", "UCBgTP2LOFVPmq15W-RH-WXA", "mea", "TR"),
  // Asia and the Pacific
  c("nhk", "NHK World", "UCSPEjw8F2nQDtmUKPFNF7_A", "asia", "EN"),
  c("cna", "CNA", "UC83jt4dlz1Gjl58fzQrrKZg", "asia", "EN"),
  c("ndtv", "NDTV", "UCZFMm1mMw0F81Z37aaEzTUA", "asia", "EN"),
  c("indiatoday", "India Today", "UCYPvAwZP8pZhSMW8qs7cVCw", "asia", "EN"),
  c("abcau", "ABC News Australia", "UCVgO39Bk5sMo66-6o6Spn6Q", "asia", "EN"),
  c("geo", "Geo News", "UC_vt34wimdCzdkrzVejwX9g", "asia", "UR"),
  c("aajtak", "Aaj Tak", "UCt4t-jeY85JegMlZ-E5UWtA", "asia", "HI"),
  c("abpnews", "ABP News", "UCRWFSbif-RFENbBrSiez1DA", "asia", "HI"),
  c("ann", "ANN News", "UCGCZAYq5Xxojl_tSXcVJhiQ", "asia", "JA"),
  c("tbs", "TBS News Dig", "UC6AG81pAkf6Lbi_1VC5NmPA", "asia", "JA"),
  c("ytn", "YTN", "UChlgI3UHCOnwUGzWzbJ3H5w", "asia", "KO"),
  c("kompas", "Kompas TV", "UC5BMIWZe9isJXLZZWPWvBlg", "asia", "ID"),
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

/** A channel's live stream: the resolved video when known, the channel's live slot otherwise. */
export const tvEmbedUrl = (ch: TvChannel, videoId?: string | null) =>
  videoId ? `${PLAYER}/${videoId}?${COMMON}` : `${PLAYER}/live_stream?channel=${ch.channelId}&${COMMON}`;
export const camEmbedUrl = (w: Webcam) => `${PLAYER}/${w.videoId}?${COMMON}`;
export const tvWatchUrl = (ch: TvChannel, videoId?: string | null) =>
  videoId ? `https://www.youtube.com/watch?v=${videoId}` : `https://www.youtube.com/channel/${ch.channelId}/live`;
export const camWatchUrl = (w: Webcam) => `https://www.youtube.com/watch?v=${w.videoId}`;
