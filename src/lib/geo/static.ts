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

/**
 * One war or armed conflict: a point on the map where the fighting is, the
 * countries it affects, a short neutral summary, and the search used for its
 * recent news.
 */
export type WarZone = {
  id: string;
  name: { pt: string; en: string };
  level: ConflictLevel;
  lat: number;
  lon: number;
  countries: string[];
  since: number;
  summary: { pt: string; en: string };
  /** Google News search for recent coverage, in English. */
  query: string;
};

export const WAR_ZONES: WarZone[] = [
  { id: "ukraine", name: { pt: "Guerra Rússia–Ucrânia", en: "Russia–Ukraine war" }, level: "war", lat: 48.0, lon: 37.8,
    countries: ["UA"], since: 2022, query: "Ukraine Russia war",
    summary: { pt: "Invasão russa em grande escala desde fevereiro de 2022. Combates na frente leste e sul, e ataques de mísseis e drones às cidades e à rede elétrica.",
      en: "Full-scale Russian invasion since February 2022. Fighting along the eastern and southern front, and missile and drone strikes on cities and the power grid." } },
  { id: "sudan", name: { pt: "Guerra civil no Sudão", en: "Sudan civil war" }, level: "war", lat: 13.63, lon: 25.35,
    countries: ["SD"], since: 2023, query: "Sudan RSF army fighting",
    summary: { pt: "Exército sudanês contra as Forças de Apoio Rápido (RSF) desde abril de 2023. Combates em Darfur e Cordofão e uma das maiores crises humanitárias do mundo.",
      en: "Sudanese army against the Rapid Support Forces (RSF) since April 2023. Fighting in Darfur and Kordofan and one of the world's largest humanitarian crises." } },
  { id: "myanmar", name: { pt: "Guerra civil em Myanmar", en: "Myanmar civil war" }, level: "war", lat: 21.9, lon: 96.0,
    countries: ["MM"], since: 2021, query: "Myanmar junta resistance fighting",
    summary: { pt: "Junta militar contra milícias da resistência e grupos étnicos armados desde o golpe de 2021.",
      en: "Military junta against resistance militias and ethnic armed groups since the 2021 coup." } },
  { id: "gaza", name: { pt: "Gaza e Israel", en: "Gaza and Israel" }, level: "high", lat: 31.42, lon: 34.37,
    countries: ["PS", "IL"], since: 2023, query: "Gaza Israel",
    summary: { pt: "Guerra entre Israel e o Hamas desde outubro de 2023, com tréguas frágeis e situação humanitária grave em Gaza.",
      en: "War between Israel and Hamas since October 2023, with fragile truces and a severe humanitarian situation in Gaza." } },
  { id: "lebanon", name: { pt: "Líbano (Israel–Hezbollah)", en: "Lebanon (Israel–Hezbollah)" }, level: "high", lat: 33.27, lon: 35.5,
    countries: ["LB"], since: 2023, query: "Lebanon Hezbollah Israel strikes",
    summary: { pt: "Confrontos entre Israel e o Hezbollah no sul do Líbano, com ataques aéreos apesar do cessar-fogo.",
      en: "Clashes between Israel and Hezbollah in southern Lebanon, with air strikes despite the ceasefire." } },
  { id: "yemen", name: { pt: "Iémen e Mar Vermelho", en: "Yemen and the Red Sea" }, level: "high", lat: 15.35, lon: 44.2,
    countries: ["YE"], since: 2014, query: "Yemen Houthi",
    summary: { pt: "Guerra civil desde 2014. Os Houthis atacam navios no Mar Vermelho, o que desvia o comércio para o Cabo da Boa Esperança.",
      en: "Civil war since 2014. The Houthis attack ships in the Red Sea, pushing trade round the Cape of Good Hope." } },
  { id: "drc", name: { pt: "Leste da RD Congo", en: "Eastern DR Congo" }, level: "high", lat: -1.68, lon: 29.22,
    countries: ["CD"], since: 2022, query: "Congo M23 fighting",
    summary: { pt: "Rebeldes do M23 e dezenas de grupos armados nas províncias de Kivu, região rica em minerais críticos.",
      en: "M23 rebels and dozens of armed groups in the Kivu provinces, a region rich in critical minerals." } },
  { id: "sahel", name: { pt: "Sahel (Mali, Burkina Faso, Níger)", en: "Sahel (Mali, Burkina Faso, Niger)" }, level: "high", lat: 14.0, lon: -1.5,
    countries: ["ML", "BF", "NE"], since: 2012, query: "Sahel jihadist attack Mali Burkina Niger",
    summary: { pt: "Insurgência jihadista e governos militares. Ataques frequentes a civis e às forças armadas.",
      en: "Jihadist insurgency and military governments. Frequent attacks on civilians and the armed forces." } },
  { id: "somalia", name: { pt: "Somália", en: "Somalia" }, level: "high", lat: 2.05, lon: 45.32,
    countries: ["SO"], since: 2006, query: "Somalia al-Shabaab",
    summary: { pt: "Insurgência do al-Shabaab contra o governo federal.", en: "Al-Shabaab insurgency against the federal government." } },
  { id: "south-sudan", name: { pt: "Sudão do Sul", en: "South Sudan" }, level: "high", lat: 8.5, lon: 31.6,
    countries: ["SS"], since: 2013, query: "South Sudan fighting",
    summary: { pt: "Violência armada e risco de regresso à guerra civil.", en: "Armed violence and a risk of renewed civil war." } },
  { id: "haiti", name: { pt: "Haiti", en: "Haiti" }, level: "high", lat: 18.54, lon: -72.34,
    countries: ["HT"], since: 2021, query: "Haiti gangs",
    summary: { pt: "Gangues armados controlam grande parte de Port-au-Prince.", en: "Armed gangs control much of Port-au-Prince." } },
  { id: "syria", name: { pt: "Síria", en: "Syria" }, level: "high", lat: 35.0, lon: 38.5,
    countries: ["SY"], since: 2011, query: "Syria fighting",
    summary: { pt: "Transição após a queda de Assad em 2024, com confrontos regionais e ataques esporádicos.",
      en: "Transition after Assad's fall in 2024, with regional clashes and sporadic strikes." } },
  { id: "nigeria", name: { pt: "Norte da Nigéria", en: "Northern Nigeria" }, level: "high", lat: 11.85, lon: 13.15,
    countries: ["NG"], since: 2009, query: "Nigeria Boko Haram bandits attack",
    summary: { pt: "Boko Haram e o Estado Islâmico no nordeste e grupos armados no noroeste.",
      en: "Boko Haram and Islamic State in the north-east, armed bandit groups in the north-west." } },
  { id: "ethiopia", name: { pt: "Etiópia (Amhara)", en: "Ethiopia (Amhara)" }, level: "high", lat: 11.6, lon: 37.4,
    countries: ["ET"], since: 2023, query: "Ethiopia Amhara Fano fighting",
    summary: { pt: "Milícias Fano contra o exército federal na região de Amhara.", en: "Fano militias against the federal army in the Amhara region." } },
];

/** Countries with ongoing armed conflict on their territory, by ISO 3166-1 alpha-2 code. */
export const CONFLICTS: { iso: string; level: ConflictLevel }[] = WAR_ZONES.flatMap((zone) =>
  zone.countries.map((iso) => ({ iso, level: zone.level })),
);
