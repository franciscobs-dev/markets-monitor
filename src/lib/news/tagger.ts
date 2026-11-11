import type { AssetClass } from "../market/types";
import type { Region } from "./types";

type Rule = { pattern: RegExp; regions?: Region[]; classes?: AssetClass[]; instruments?: string[] };

const escape = (word: string) => word.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

/**
 * Whole-word pattern: the words must not be part of a longer word ("oil" does
 * not match "turmoil"). Case-insensitive unless `exactCase` is set, which is
 * needed for abbreviations such as "US" that are also common words.
 */
function words(list: string[], exactCase = false): RegExp {
  return new RegExp(`(?<![\\p{L}\\p{N}])(?:${list.map(escape).join("|")})(?![\\p{L}\\p{N}])`, exactCase ? "u" : "iu");
}

const country = (names: string[], region: Region, instrument?: string): Rule => ({
  pattern: words(names),
  regions: [region],
  instruments: instrument ? [instrument] : [],
});

/**
 * Rules are applied in this order, and tags keep the order in which rules
 * first produce them: countries, then indices, currencies, commodities, rates
 * and crypto. Country names give a region and the country's index, not a class.
 */
const RULES: Rule[] = [
  // Countries and places.
  { pattern: words(["US", "U.S.", "USA"], true), regions: ["americas"], instruments: ["sp500"] },
  country(["United States", "America", "American", "Americans", "Washington"], "americas"),
  country(["Canada", "Canadian"], "americas", "msci-ca"),
  country(["Mexico", "Mexican"], "americas", "msci-mx"),
  country(["Brazil", "Brazilian"], "americas", "msci-br"),
  country(["Argentina", "Chile", "Colombia", "Peru", "Venezuela", "Latin America"], "americas"),
  { pattern: words(["EU", "UK"], true), regions: ["europe"] },
  country(["Europe", "European", "eurozone", "euro zone", "Brussels"], "europe"),
  country(["Britain", "British", "United Kingdom", "England", "London"], "europe", "msci-gb"),
  country(["Germany", "German", "Berlin", "Frankfurt"], "europe", "msci-de"),
  country(["France", "French", "Paris"], "europe", "msci-fr"),
  country(["Italy", "Italian"], "europe", "msci-it"),
  country(["Spain", "Spanish"], "europe", "msci-es"),
  country(["Netherlands", "Dutch"], "europe", "msci-nl"),
  country(["Switzerland", "Swiss"], "europe", "msci-ch"),
  country(["Ukraine", "Ukrainian", "Russia", "Russian", "Moscow", "Kyiv", "Poland", "Polish", "Ireland", "Sweden", "Norway"], "europe"),
  country(["Japan", "Japanese", "Tokyo"], "asia", "msci-jp"),
  country(["China", "Chinese", "Beijing", "Shanghai"], "asia", "msci-cn"),
  country(["Hong Kong"], "asia", "msci-hk"),
  country(["India", "Indian", "Mumbai"], "asia", "msci-in"),
  country(["South Korea", "Korea", "Korean", "Seoul"], "asia", "msci-kr"),
  country(["Taiwan", "Taiwanese"], "asia", "msci-tw"),
  country(["Singapore"], "asia", "msci-sg"),
  country(["Australia", "Australian"], "asia", "msci-au"),
  country(["Asia", "Asian", "Indonesia", "Vietnam", "Thailand", "Philippines", "Malaysia", "New Zealand"], "asia"),
  country(["South Africa", "South African"], "mea", "msci-za"),
  country(["Middle East", "Israel", "Israeli", "Iran", "Iranian", "Gaza", "Lebanon", "Syria", "Iraq", "Yemen", "Saudi", "Saudi Arabia", "UAE", "Dubai", "Qatar", "Gulf", "Turkey", "Turkish", "Egypt", "Nigeria", "Africa", "African", "Kenya", "Ethiopia", "Madagascar", "Morocco", "Algeria", "Ghana", "Sudan", "Libya", "Jordan"], "mea"),

  // Equity indices.
  { pattern: words(["S&P 500", "S&P"]), regions: ["americas"], classes: ["index"], instruments: ["sp500"] },
  { pattern: words(["Nasdaq"]), regions: ["americas"], classes: ["index"], instruments: ["nasdaq100"] },
  { pattern: words(["Dow", "Dow Jones", "Wall Street"]), regions: ["americas"], classes: ["index"] },
  { pattern: words(["FTSE"]), regions: ["europe"], classes: ["index"], instruments: ["msci-gb"] },
  { pattern: words(["DAX"], true), regions: ["europe"], classes: ["index"], instruments: ["msci-de"] },
  { pattern: words(["CAC"], true), regions: ["europe"], classes: ["index"], instruments: ["msci-fr"] },
  { pattern: words(["Nikkei", "Topix"]), regions: ["asia"], classes: ["index"], instruments: ["msci-jp"] },
  { pattern: words(["Hang Seng"]), regions: ["asia"], classes: ["index"], instruments: ["msci-hk"] },
  { pattern: words(["Sensex", "Nifty"]), regions: ["asia"], classes: ["index"], instruments: ["msci-in"] },
  { pattern: words(["Kospi"]), regions: ["asia"], classes: ["index"], instruments: ["msci-kr"] },
  { pattern: words(["stock", "stocks", "shares", "equities", "equity", "stock market", "stock markets", "sell-off", "selloff", "rally"]), classes: ["index"] },

  // Currencies.
  { pattern: words(["euro", "euros"]), regions: ["europe"], classes: ["forex"], instruments: ["eurusd"] },
  { pattern: words(["yen"]), regions: ["asia"], classes: ["forex"], instruments: ["usdjpy"] },
  { pattern: words(["sterling", "pound", "pounds"]), regions: ["europe"], classes: ["forex"], instruments: ["gbpusd"] },
  { pattern: words(["yuan", "renminbi"]), regions: ["asia"], classes: ["forex"], instruments: ["usdcny"] },
  { pattern: words(["Swiss franc", "franc"]), regions: ["europe"], classes: ["forex"], instruments: ["usdchf"] },
  { pattern: words(["rupee"]), regions: ["asia"], classes: ["forex"], instruments: ["usdinr"] },
  { pattern: words(["peso"]), regions: ["americas"], classes: ["forex"], instruments: ["usdmxn"] },
  { pattern: words(["dollar", "greenback", "currency", "currencies", "forex", "exchange rate"]), classes: ["forex"] },

  // Commodities.
  { pattern: words(["oil", "crude"]), classes: ["commodity"], instruments: ["brent", "wti"] },
  { pattern: words(["Brent"]), classes: ["commodity"], instruments: ["brent"] },
  { pattern: words(["WTI"], true), classes: ["commodity"], instruments: ["wti"] },
  { pattern: words(["OPEC", "OPEC+"]), regions: ["mea"], classes: ["commodity"], instruments: ["brent", "wti"] },
  { pattern: words(["gold", "bullion"]), classes: ["commodity"], instruments: ["gold"] },
  { pattern: words(["silver"]), classes: ["commodity"], instruments: ["silver"] },
  { pattern: words(["copper"]), classes: ["commodity"], instruments: ["copper"] },
  { pattern: words(["platinum"]), classes: ["commodity"], instruments: ["platinum"] },
  { pattern: words(["natural gas", "LNG", "gas prices"]), classes: ["commodity"], instruments: ["natgas"] },
  { pattern: words(["wheat", "corn", "soybeans", "grain", "grains", "commodity", "commodities"]), classes: ["commodity"] },

  // Rates and central banks.
  // "Fed" only with a capital: "fed up" is not the Federal Reserve.
  { pattern: words(["Fed", "FOMC"], true), regions: ["americas"], classes: ["rate"] },
  { pattern: words(["Federal Reserve", "Powell"]), regions: ["americas"], classes: ["rate"] },
  { pattern: words(["ECB", "Lagarde", "European Central Bank"]), regions: ["europe"], classes: ["rate", "forex"], instruments: ["eurusd"] },
  { pattern: words(["Bank of England", "BoE"]), regions: ["europe"], classes: ["rate", "forex"], instruments: ["gbpusd"] },
  { pattern: words(["Bank of Japan", "BoJ"]), regions: ["asia"], classes: ["rate", "forex"], instruments: ["usdjpy"] },
  { pattern: words(["Treasury", "Treasuries", "T-bill", "T-bills"]), regions: ["americas"], classes: ["rate"], instruments: ["us10y"] },
  { pattern: words(["interest rate", "interest rates", "rate cut", "rate cuts", "rate hike", "rate hikes", "central bank", "central banks", "bond", "bonds", "yield", "yields", "inflation", "monetary policy"]), classes: ["rate"] },

  // Crypto.
  { pattern: words(["bitcoin", "BTC"]), classes: ["crypto"], instruments: ["btc"] },
  { pattern: words(["ether", "ethereum"]), classes: ["crypto"], instruments: ["eth"] },
  { pattern: words(["solana"]), classes: ["crypto"], instruments: ["sol"] },
  { pattern: words(["XRP"]), classes: ["crypto"], instruments: ["xrp"] },
  { pattern: words(["dogecoin"]), classes: ["crypto"], instruments: ["doge"] },
  { pattern: words(["crypto", "cryptocurrency", "cryptocurrencies", "stablecoin", "stablecoins"]), classes: ["crypto"] },
];

/** Regions, asset classes and catalog instruments a headline is about, by keyword rules. */
export function tag(title: string): { regions: Region[]; assetClasses: AssetClass[]; instrumentIds: string[] } {
  const regions = new Set<Region>();
  const classes = new Set<AssetClass>();
  const instruments = new Set<string>();
  for (const rule of RULES) {
    if (!rule.pattern.test(title)) continue;
    rule.regions?.forEach((r) => regions.add(r));
    rule.classes?.forEach((c) => classes.add(c));
    rule.instruments?.forEach((i) => instruments.add(i));
  }
  return { regions: [...regions], assetClasses: [...classes], instrumentIds: [...instruments] };
}
