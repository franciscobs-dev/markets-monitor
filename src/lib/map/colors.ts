import type { PublicInstrument } from "../api/handlers";
import type { Quote } from "../market/types";

/** Names of the CSS variables of the diverging scale, defined per theme in globals.css. */
export type MapColor =
  | "--map-d3" | "--map-d2" | "--map-d1" | "--map-0" | "--map-u1" | "--map-u2" | "--map-u3" | "--map-none";

/** Scale steps in display order. Labels are numeric ranges and need no translation. */
export const LEGEND_STEPS: { color: MapColor; label: string }[] = [
  { color: "--map-d3", label: "≤ −2%" },
  { color: "--map-d2", label: "−2 a −1%" },
  { color: "--map-d1", label: "−1 a 0%" },
  { color: "--map-0", label: "0%" },
  { color: "--map-u1", label: "0 a +1%" },
  { color: "--map-u2", label: "+1 a +2%" },
  { color: "--map-u3", label: "≥ +2%" },
];

/** The scale step for a daily change in percent; no value gives the neutral colour. */
export function colorForChange(changePct: number | undefined): MapColor {
  if (changePct === undefined || Number.isNaN(changePct)) return "--map-none";
  if (changePct <= -2) return "--map-d3";
  if (changePct <= -1) return "--map-d2";
  if (changePct < 0) return "--map-d1";
  if (changePct === 0) return "--map-0";
  if (changePct < 1) return "--map-u1";
  if (changePct < 2) return "--map-u2";
  return "--map-u3";
}

export type CountryChange = { changePct: number; instrumentId: string; name: string; asOf: string; stale: boolean };

/**
 * Daily change per country (ISO alpha-2). A country with several indices
 * takes the first one, in catalog order, that has a quote.
 */
export function buildCountryChanges(indices: PublicInstrument[], quotes: Map<string, Quote>): Record<string, CountryChange> {
  const byCountry: Record<string, CountryChange> = {};
  for (const instrument of indices) {
    const quote = quotes.get(instrument.id);
    if (!instrument.country || !quote || byCountry[instrument.country]) continue;
    byCountry[instrument.country] = {
      changePct: quote.changePct,
      instrumentId: instrument.id,
      name: instrument.name,
      asOf: quote.asOf,
      stale: quote.stale,
    };
  }
  return byCountry;
}
