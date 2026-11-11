import { tag } from "./tagger";

test("a Fed headline is Americas, rates", () => {
  expect(tag("Fed holds interest rates steady as inflation cools")).toMatchObject({ regions: ["americas"], assetClasses: ["rate"] });
});

test("oil headlines are commodities and link to the oil instruments", () => {
  const t = tag("Oil prices jump after OPEC+ extends output cuts");
  expect(t.assetClasses).toEqual(["commodity"]);
  expect(t.instrumentIds).toEqual(expect.arrayContaining(["brent", "wti"]));
  expect(t.regions).toEqual(["mea"]);
});

test("a country name links to that country's index and region", () => {
  expect(tag("Japan's Nikkei slides as yen strengthens")).toEqual({
    regions: ["asia"],
    assetClasses: ["index", "forex"],
    instrumentIds: ["msci-jp", "usdjpy"],
  });
});

test("crypto words link to the coins", () => {
  expect(tag("Bitcoin and ether rebound after ETF inflows")).toMatchObject({ assetClasses: ["crypto"], instrumentIds: ["btc", "eth"] });
});

test("matching is whole-word: 'Iran' does not match 'Ukraine', 'oil' does not match 'turmoil'", () => {
  expect(tag("Turmoil at Ukrainian ports")).toEqual({ regions: ["europe"], assetClasses: [], instrumentIds: [] });
});

test("ECB headlines are Europe, rates, and link to EUR/USD", () => {
  expect(tag("ECB's Lagarde signals December rate cut")).toEqual({
    regions: ["europe"], assetClasses: ["rate", "forex"], instrumentIds: ["eurusd"],
  });
});

test("an African country is Middle East and Africa", () => {
  expect(tag("US warns Madagascar over growing military ties with Russia").regions).toEqual(["americas", "europe", "mea"]);
});

test("a headline with nothing recognisable has no tags", () => {
  // "Poundland" is not "pound": matching is whole-word.
  expect(tag("Poundland set for more time to secure a rescue deal")).toEqual({ regions: [], assetClasses: [], instrumentIds: [] });
  expect(tag("Celebrity chef opens new restaurant")).toEqual({ regions: [], assetClasses: [], instrumentIds: [] });
});

test("tags are unique and in a stable order", () => {
  const t = tag("US stocks: Dow, S&P 500 and Nasdaq fall; Wall Street awaits Fed");
  expect(t.regions).toEqual(["americas"]);
  expect(t.assetClasses).toEqual(["index", "rate"]);
  expect(t.instrumentIds).toEqual(["sp500", "nasdaq100"]);
});

test("'US' is matched only in capitals, so the pronoun 'us' is not the United States", () => {
  expect(tag("Join us for the briefing").regions).toEqual([]);
  expect(tag("US jobs report beats forecasts").regions).toEqual(["americas"]);
  expect(tag("U.S. retail sales rise").regions).toEqual(["americas"]);
});

test("the verb 'fed' is not the Federal Reserve", () => {
  expect(tag("Farmers fed up with new rules").regions).toEqual([]);
  expect(tag("Fed minutes show split").regions).toEqual(["americas"]);
});
