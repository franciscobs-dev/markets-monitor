// @vitest-environment node
import { ProviderError } from "../types";
import { createFredProvider } from "./fred";
import { failingFetch, fakeFetch, fixture, instrument } from "./test-helpers";

const csv = fixture("fred/dgs10.csv");
const now = () => new Date("2026-11-10T18:00:00Z");

test("maps a successful response to Quote[] with exact fixture values", async () => {
  const { fn } = fakeFetch(() => ({ body: csv }));
  const [us10y] = await createFredProvider(fn, now).getQuotes([instrument("us10y")]);
  expect(us10y).toMatchObject({ instrumentId: "us10y", price: 4.88, asOf: "2026-11-09T00:00:00.000Z", delayed: true, stale: false });
});

test("computes change and changePct from the last two observations", async () => {
  const { fn } = fakeFetch(() => ({ body: csv }));
  const [us10y] = await createFredProvider(fn, now).getQuotes([instrument("us10y")]);
  expect(us10y.change).toBeCloseTo(0.02, 10);
  expect(us10y.changePct).toBeCloseTo((0.02 / 4.86) * 100, 8);
});

test("requests one series per instrument", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: csv }));
  await createFredProvider(fn, now).getQuotes([instrument("us10y"), instrument("us2y")]);
  expect(calls.map((c) => new URL(c.url).searchParams.get("id"))).toEqual(["DGS10", "DGS2"]);
  expect(new URL(calls[0].url).searchParams.get("cosd")).toBe("2026-10-20");
});

test("skips days without an observation", async () => {
  const body = "observation_date,DGS10\n2026-11-05,4.84\n2026-11-06,4.86\n2026-11-09,.\n2026-11-10,\n";
  const { fn } = fakeFetch(() => ({ body }));
  const [us10y] = await createFredProvider(fn, now).getQuotes([instrument("us10y")]);
  expect(us10y).toMatchObject({ price: 4.86, asOf: "2026-11-06T00:00:00.000Z" });
});

test("keeps a legitimate value of zero", async () => {
  const body = "observation_date,T10Y2Y\n2026-11-06,0.05\n2026-11-09,0.00\n";
  const { fn } = fakeFetch(() => ({ body }));
  const [spread] = await createFredProvider(fn, now).getQuotes([instrument("us10y2y")]);
  expect(spread).toMatchObject({ price: 0, changePct: -100 });
  expect(spread.change).toBeCloseTo(-0.05, 10);
});

test("reports changePct 0 when the previous value is zero", async () => {
  const body = "observation_date,T10Y2Y\n2026-11-06,0.00\n2026-11-09,0.05\n";
  const { fn } = fakeFetch(() => ({ body }));
  const [spread] = await createFredProvider(fn, now).getQuotes([instrument("us10y2y")]);
  expect(spread.changePct).toBe(0);
});

test("omits a series that fails while others succeed", async () => {
  const { fn } = fakeFetch((url) => (url.includes("DGS2") ? { status: 404, body: "<html>Error</html>" } : { body: csv }));
  const quotes = await createFredProvider(fn, now).getQuotes([instrument("us10y"), instrument("us2y")]);
  expect(quotes.map((q) => q.instrumentId)).toEqual(["us10y"]);
});

test("throws ProviderError when every series fails", async () => {
  const { fn } = fakeFetch(() => ({ status: 404, body: "<html>Error</html>" }));
  await expect(createFredProvider(fn, now).getQuotes([instrument("us10y")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on HTTP 200 with a body that is not the expected CSV", async () => {
  const { fn } = fakeFetch(() => ({ body: "<!DOCTYPE html><html>Error</html>" }));
  await expect(createFredProvider(fn, now).getQuotes([instrument("us10y")])).rejects.toBeInstanceOf(ProviderError);
});

test("throws ProviderError on a network failure", async () => {
  await expect(createFredProvider(failingFetch, now).getQuotes([instrument("us10y")])).rejects.toBeInstanceOf(ProviderError);
});

test("getHistory returns ascending daily candles for 1M", async () => {
  const { fn, calls } = fakeFetch(() => ({ body: csv }));
  const candles = await createFredProvider(fn, now).getHistory(instrument("us10y"), "1M");
  expect(candles).toHaveLength(11);
  expect(candles[0]).toEqual({ time: "2026-10-26", open: 5, high: 5, low: 5, close: 5 });
  expect(candles[10].time).toBe("2026-11-09");
  expect(new URL(calls[0].url).searchParams.get("cosd")).toBe("2026-10-11");
});

test("quotes are marked date-only", async () => {
  const { fn } = fakeFetch(() => ({ body: csv }));
  const [us10y] = await createFredProvider(fn, now).getQuotes([instrument("us10y")]);
  expect(us10y.dateOnly).toBe(true);
});
