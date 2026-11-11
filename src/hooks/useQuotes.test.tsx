import { renderHook, waitFor } from "@testing-library/react";
import { instrumentOf, mockFetch, Providers, quoteOf } from "@/test-utils";
import { nextRefreshMs, quotesUrl, refreshMs, useQuotes } from "./useQuotes";

afterEach(() => vi.unstubAllGlobals());

test("useQuotes requests sorted, de-duplicated ids", async () => {
  const calls = mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc"), quoteOf("eth")] } }) });
  const list = [instrumentOf("eth"), instrumentOf("btc"), instrumentOf("eth")];
  const { result } = renderHook(() => useQuotes(list), { wrapper: Providers });
  await waitFor(() => expect(result.current.quotes.size).toBe(2));
  expect(calls).toEqual(["/api/quotes?ids=btc,eth"]);
  expect(result.current.quotes.get("btc")?.price).toBe(100);
});

test("no request for an empty list", () => {
  const calls = mockFetch({});
  const { result } = renderHook(() => useQuotes([]), { wrapper: Providers });
  expect(quotesUrl([])).toBeNull();
  expect(calls).toEqual([]);
  expect(result.current.isLoading).toBe(false);
});

test("a failed request is reported as an error", async () => {
  mockFetch({ "/api/quotes": () => ({ status: 500, body: { error: "internal" } }) });
  const list = [instrumentOf("btc")];
  const { result } = renderHook(() => useQuotes(list), { wrapper: Providers });
  await waitFor(() => expect(result.current.error).toBeDefined());
});

test("refresh interval follows the fastest class, never below 30 s", () => {
  expect(refreshMs([instrumentOf("btc")])).toBe(120_000);
  expect(refreshMs([instrumentOf("sp500", { assetClass: "index" })])).toBe(1_800_000);
  expect(refreshMs([instrumentOf("sp500", { assetClass: "index" }), instrumentOf("btc")])).toBe(120_000);
  expect(refreshMs([])).toBe(30_000);
});

test("polls every minute while a quote is missing or out of date, at the normal pace otherwise", () => {
  const list = [instrumentOf("sp500", { assetClass: "index" }), instrumentOf("nasdaq100", { assetClass: "index" })];
  expect(nextRefreshMs(list, [quoteOf("sp500"), quoteOf("nasdaq100")])).toBe(1_800_000);
  expect(nextRefreshMs(list, [quoteOf("sp500")])).toBe(60_000);
  expect(nextRefreshMs(list, [quoteOf("sp500"), quoteOf("nasdaq100", { stale: true })])).toBe(60_000);
  expect(nextRefreshMs(list, undefined)).toBe(60_000);
  expect(nextRefreshMs([instrumentOf("btc")], [quoteOf("btc", { stale: true })])).toBe(60_000);
});

test("when a later request fails, the quotes kept from before are marked out of date", async () => {
  let ok = true;
  mockFetch({ "/api/quotes": () => (ok ? { body: { quotes: [quoteOf("btc")] } } : { status: 500, body: {} }) });
  const list = [instrumentOf("btc")];
  const { result } = renderHook(() => useQuotes(list), { wrapper: Providers });
  await waitFor(() => expect(result.current.quotes.get("btc")?.stale).toBe(false));
  ok = false;
  await result.current.refresh();
  await waitFor(() => expect(result.current.error).toBeDefined());
  expect(result.current.quotes.get("btc")).toMatchObject({ price: 100, stale: true });
});
