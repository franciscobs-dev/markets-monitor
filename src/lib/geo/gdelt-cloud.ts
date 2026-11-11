import { GeoSourceError, RANGE_DAYS, type GeoEvent, type TimeRange } from "./types";

/**
 * GDELT Cloud (gdeltcloud.com), a paid API with query units. Used only when
 * GDELT_API_KEY is set; every call is cached by the caller so a whole day of
 * use costs a handful of queries.
 */

const BASE = "https://gdeltcloud.com/api/v2";
const TIMEOUT_MS = 20_000;
const MAX_BYTES = 8 * 1024 * 1024;

/** ISO 3166-1 alpha-3 → alpha-2, for the countries the map and filters know. */
const ISO3: Record<string, string> = {
  AFG: "AF", AGO: "AO", ALB: "AL", AND: "AD", ARE: "AE", ARG: "AR", ARM: "AM", ATG: "AG", AUS: "AU", AUT: "AT", AZE: "AZ",
  BDI: "BI", BEL: "BE", BEN: "BJ", BFA: "BF", BGD: "BD", BGR: "BG", BHR: "BH", BHS: "BS", BIH: "BA", BLR: "BY", BLZ: "BZ",
  BOL: "BO", BRA: "BR", BRB: "BB", BRN: "BN", BTN: "BT", BWA: "BW", CAF: "CF", CAN: "CA", CHE: "CH", CHL: "CL", CHN: "CN",
  CIV: "CI", CMR: "CM", COD: "CD", COG: "CG", COL: "CO", COM: "KM", CPV: "CV", CRI: "CR", CUB: "CU", CYP: "CY", CZE: "CZ",
  DEU: "DE", DJI: "DJ", DMA: "DM", DNK: "DK", DOM: "DO", DZA: "DZ", ECU: "EC", EGY: "EG", ERI: "ER", ESH: "EH", ESP: "ES",
  EST: "EE", ETH: "ET", FIN: "FI", FJI: "FJ", FRA: "FR", FSM: "FM", GAB: "GA", GBR: "GB", GEO: "GE", GHA: "GH", GIN: "GN",
  GMB: "GM", GNB: "GW", GNQ: "GQ", GRC: "GR", GRD: "GD", GRL: "GL", GTM: "GT", GUY: "GY", HKG: "HK", HND: "HN", HRV: "HR",
  HTI: "HT", HUN: "HU", IDN: "ID", IND: "IN", IRL: "IE", IRN: "IR", IRQ: "IQ", ISL: "IS", ISR: "IL", ITA: "IT", JAM: "JM",
  JOR: "JO", JPN: "JP", KAZ: "KZ", KEN: "KE", KGZ: "KG", KHM: "KH", KIR: "KI", KNA: "KN", KOR: "KR", KWT: "KW", LAO: "LA",
  LBN: "LB", LBR: "LR", LBY: "LY", LCA: "LC", LIE: "LI", LKA: "LK", LSO: "LS", LTU: "LT", LUX: "LU", LVA: "LV", MAC: "MO",
  MAR: "MA", MCO: "MC", MDA: "MD", MDG: "MG", MDV: "MV", MEX: "MX", MHL: "MH", MKD: "MK", MLI: "ML", MLT: "MT", MMR: "MM",
  MNE: "ME", MNG: "MN", MOZ: "MZ", MRT: "MR", MUS: "MU", MWI: "MW", MYS: "MY", NAM: "NA", NCL: "NC", NER: "NE", NGA: "NG",
  NIC: "NI", NLD: "NL", NOR: "NO", NPL: "NP", NRU: "NR", NZL: "NZ", OMN: "OM", PAK: "PK", PAN: "PA", PER: "PE", PHL: "PH",
  PLW: "PW", PNG: "PG", POL: "PL", PRI: "PR", PRK: "KP", PRT: "PT", PRY: "PY", PSE: "PS", QAT: "QA", ROU: "RO", RUS: "RU",
  RWA: "RW", SAU: "SA", SDN: "SD", SEN: "SN", SGP: "SG", SLB: "SB", SLE: "SL", SLV: "SV", SMR: "SM", SOM: "SO", SRB: "RS",
  SSD: "SS", STP: "ST", SUR: "SR", SVK: "SK", SVN: "SI", SWE: "SE", SWZ: "SZ", SYC: "SC", SYR: "SY", TCD: "TD", TGO: "TG",
  THA: "TH", TJK: "TJ", TKM: "TM", TLS: "TL", TON: "TO", TTO: "TT", TUN: "TN", TUR: "TR", TUV: "TV", TWN: "TW", TZA: "TZ",
  UGA: "UG", UKR: "UA", URY: "UY", USA: "US", UZB: "UZ", VAT: "VA", VCT: "VC", VEN: "VE", VNM: "VN", VUT: "VU", WSM: "WS",
  XKX: "XK", YEM: "YE", ZAF: "ZA", ZMB: "ZM", ZWE: "ZW",
};

export const iso3to2 = (iso3: unknown): string | null => (typeof iso3 === "string" ? ISO3[iso3] ?? null : null);

export type CountryActivity = {
  events: number;
  stories: number;
  /** The most significant events of the day, newest wording from GDELT, without duplicates. */
  top: { title: string; significance: number }[];
};

async function getJson(path: string, params: URLSearchParams, key: string, fetchFn: typeof fetch): Promise<unknown> {
  let body: string;
  try {
    const response = await fetchFn(`${BASE}${path}?${params}`, {
      headers: { authorization: `Bearer ${key}`, accept: "application/json", "user-agent": "MarketsMonitor/1.0" },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) throw new GeoSourceError(`gdelt-cloud ${path}: HTTP ${response.status}`);
    body = await response.text();
    if (body.length > MAX_BYTES) throw new GeoSourceError(`gdelt-cloud ${path}: response too large`);
  } catch (cause) {
    if (cause instanceof GeoSourceError) throw cause;
    throw new GeoSourceError(`gdelt-cloud ${path}: request failed: ${cause instanceof Error ? cause.message : String(cause)}`);
  }
  try {
    return JSON.parse(body);
  } catch {
    throw new GeoSourceError(`gdelt-cloud ${path}: invalid JSON`);
  }
}

type Obj = Record<string, unknown>;
const isObj = (v: unknown): v is Obj => typeof v === "object" && v !== null;
const num = (v: unknown) => (typeof v === "number" && Number.isFinite(v) ? v : 0);
const str = (v: unknown) => (typeof v === "string" ? v.trim() : "");

/** Reads a `/countries?include_event_metrics=true` response into activity per ISO alpha-2 country. */
export function parseCountries(doc: unknown): Record<string, CountryActivity> {
  if (!isObj(doc) || !Array.isArray(doc.data)) throw new GeoSourceError("gdelt-cloud countries: no data");
  const out: Record<string, CountryActivity> = {};
  for (const row of doc.data) {
    if (!isObj(row)) continue;
    const iso = iso3to2(row.iso3);
    if (iso) out[iso] = { events: num(row.events), stories: num(row.stories), top: [] };
  }
  const byCountry = Array.isArray(doc.event_metrics_by_country) ? doc.event_metrics_by_country : [];
  for (const entry of byCountry) {
    if (!isObj(entry)) continue;
    const iso = iso3to2(entry.iso3);
    if (!iso) continue;
    const target = (out[iso] ??= { events: 0, stories: 0, top: [] });
    const seen = new Set<string>();
    const maxima = Array.isArray(entry.maxima) ? entry.maxima : [];
    for (const m of maxima) {
      if (!isObj(m) || !isObj(m.event)) continue;
      const title = str(m.event.title);
      if (!title || seen.has(title)) continue;
      seen.add(title);
      target.top.push({ title, significance: m.metric === "significance" ? num(m.value) : 0 });
    }
    target.top.sort((a, b) => b.significance - a.significance);
    target.top = target.top.slice(0, 4);
  }
  return out;
}

/** Activity per country for one day (UTC date, YYYY-MM-DD). */
export async function fetchCountryActivity(key: string, date: string, fetchFn: typeof fetch = fetch): Promise<Record<string, CountryActivity>> {
  const params = new URLSearchParams({ basis: "reporting", include_event_metrics: "true", date_start: date, date_end: date });
  return parseCountries(await getJson("/countries", params, key, fetchFn));
}

const FIGHTING = "Battles,Explosions/Remote violence,Violence against civilians";

/** Reads an `/events` response into map points; events without coordinates are skipped. */
export function parseFighting(doc: unknown, now: Date): GeoEvent[] {
  if (!isObj(doc) || !Array.isArray(doc.data)) throw new GeoSourceError("gdelt-cloud events: no data");
  const events: GeoEvent[] = [];
  for (const row of doc.data) {
    if (!isObj(row) || !isObj(row.geo)) continue;
    const lat = row.geo.latitude;
    const lon = row.geo.longitude;
    const title = str(row.title);
    if (typeof lat !== "number" || typeof lon !== "number" || !title) continue;
    const articles = Array.isArray(row.top_articles) ? row.top_articles.filter(isObj) : [];
    const url = [str(articles[0]?.url), str(row.primary_story_url), str(row.url)].find((u) => /^https?:\/\//.test(u));
    if (!url) continue;
    const day = str(row.event_date);
    const at = /^\d{4}-\d{2}-\d{2}$/.test(day) ? `${day}T12:00:00.000Z` : now.toISOString();
    const fatalities = typeof row.fatalities === "number" && row.fatalities > 0 ? row.fatalities : undefined;
    events.push({
      id: `gdelt:${str(row.id) || events.length}`,
      layer: "fighting",
      title,
      lat,
      lon,
      at: at > now.toISOString() ? now.toISOString() : at,
      url,
      fatalities,
      place: [str(row.geo.location), str(row.geo.country)].filter(Boolean).join(", ") || undefined,
    });
  }
  return events;
}

/** The most significant fighting events of the last `range`, at most 100. */
export async function fetchFighting(key: string, range: TimeRange, fetchFn: typeof fetch = fetch, now = new Date()): Promise<GeoEvent[]> {
  const params = new URLSearchParams({ category: FIGHTING, days: String(RANGE_DAYS[range]), limit: "100", sort: "significance" });
  return parseFighting(await getJson("/events", params, key, fetchFn), now);
}
