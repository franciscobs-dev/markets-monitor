/**
 * Hand-kept map layers. These do not update by themselves: review them when
 * the situation changes, and bump CONFLICTS_REVIEWED.
 */

export type Chokepoint = { id: string; name: { pt: string; en: string }; lat: number; lon: number; note: { pt: string; en: string } };

/** Maritime chokepoints that move oil, gas and container prices when disrupted. */
export const CHOKEPOINTS: Chokepoint[] = [
  { id: "hormuz", name: { pt: "Estreito de Ormuz", en: "Strait of Hormuz" }, lat: 26.57, lon: 56.25,
    note: { pt: "Saída do petróleo e GNL do Golfo Pérsico.", en: "Outlet for Persian Gulf oil and LNG." } },
  { id: "bab-el-mandeb", name: { pt: "Bab el-Mandeb", en: "Bab el-Mandeb" }, lat: 12.58, lon: 43.33,
    note: { pt: "Entrada sul do Mar Vermelho, rota para o Suez.", en: "Southern gate of the Red Sea, route to Suez." } },
  { id: "suez", name: { pt: "Canal do Suez", en: "Suez Canal" }, lat: 30.6, lon: 32.33,
    note: { pt: "Ligação Ásia–Europa para contentores e petróleo.", en: "Asia–Europe link for containers and oil." } },
  { id: "malacca", name: { pt: "Estreito de Malaca", en: "Strait of Malacca" }, lat: 2.5, lon: 101.4,
    note: { pt: "Principal rota de petróleo para a China, Japão e Coreia.", en: "Main oil route to China, Japan and Korea." } },
  { id: "taiwan", name: { pt: "Estreito de Taiwan", en: "Taiwan Strait" }, lat: 24.5, lon: 119.5,
    note: { pt: "Rota de contentores e semicondutores.", en: "Container and semiconductor route." } },
  { id: "panama", name: { pt: "Canal do Panamá", en: "Panama Canal" }, lat: 9.08, lon: -79.68,
    note: { pt: "Ligação Atlântico–Pacífico; sensível a secas.", en: "Atlantic–Pacific link; sensitive to drought." } },
  { id: "bosporus", name: { pt: "Bósforo", en: "Bosporus" }, lat: 41.12, lon: 29.07,
    note: { pt: "Saída do Mar Negro: cereais e petróleo.", en: "Black Sea outlet: grain and oil." } },
  { id: "gibraltar", name: { pt: "Estreito de Gibraltar", en: "Strait of Gibraltar" }, lat: 35.95, lon: -5.6,
    note: { pt: "Entrada do Mediterrâneo.", en: "Gateway to the Mediterranean." } },
  { id: "danish-straits", name: { pt: "Estreitos dinamarqueses", en: "Danish Straits" }, lat: 55.6, lon: 10.9,
    note: { pt: "Saída do Báltico, incluindo petróleo russo.", en: "Baltic outlet, including Russian oil." } },
  { id: "good-hope", name: { pt: "Cabo da Boa Esperança", en: "Cape of Good Hope" }, lat: -34.36, lon: 18.47,
    note: { pt: "Desvio quando o Mar Vermelho fecha.", en: "Detour when the Red Sea is closed." } },
];

/** Date of the last review of CONFLICTS. */
export const CONFLICTS_REVIEWED = "2026-11-11";

export type ConflictLevel = "war" | "high";
/** Countries with ongoing armed conflict on their territory, by ISO 3166-1 alpha-2 code. */
export const CONFLICTS: { iso: string; level: ConflictLevel }[] = [
  { iso: "UA", level: "war" },
  { iso: "SD", level: "war" },
  { iso: "MM", level: "war" },
  { iso: "PS", level: "high" },
  { iso: "IL", level: "high" },
  { iso: "LB", level: "high" },
  { iso: "YE", level: "high" },
  { iso: "CD", level: "high" },
  { iso: "SO", level: "high" },
  { iso: "ML", level: "high" },
  { iso: "BF", level: "high" },
  { iso: "NE", level: "high" },
  { iso: "SS", level: "high" },
  { iso: "HT", level: "high" },
];
