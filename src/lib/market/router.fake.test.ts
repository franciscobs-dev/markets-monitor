// @vitest-environment node
afterEach(() => {
  vi.unstubAllEnvs();
  vi.resetModules();
});

test("MARKET_PROVIDER=fake serves every class from the fake provider", async () => {
  vi.stubEnv("MARKET_PROVIDER", "fake");
  vi.stubEnv("NODE_ENV", "development");
  const { getProvider } = await import("./router");
  const { instrument } = await import("./adapters/test-helpers");
  const provider = getProvider("index");
  const [first] = await provider.getQuotes([instrument("sp500")]);
  const [again] = await provider.getQuotes([instrument("sp500")]);
  expect(first).toEqual(again);
  expect(first).toMatchObject({ instrumentId: "sp500", stale: false });
  expect(first.price).toBeGreaterThan(0);
  expect(await provider.getHistory(instrument("sp500"), "1M")).toHaveLength(30);
});

test("the fake provider is refused in production", async () => {
  vi.stubEnv("MARKET_PROVIDER", "fake");
  vi.stubEnv("NODE_ENV", "production");
  const { getProvider } = await import("./router");
  expect(() => getProvider("index")).toThrow(/not allowed in production/);
});

test("the fake provider fails while its failure file exists", async () => {
  const { mkdtempSync, writeFileSync, rmSync } = await import("node:fs");
  const { join } = await import("node:path");
  const { tmpdir } = await import("node:os");
  const file = join(mkdtempSync(join(tmpdir(), "mm-")), "fail");
  vi.stubEnv("MARKET_PROVIDER", "fake");
  vi.stubEnv("NODE_ENV", "development");
  vi.stubEnv("MARKET_PROVIDER_FAIL_FILE", file);
  const { getProvider } = await import("./router");
  const { instrument } = await import("./adapters/test-helpers");
  const { ProviderError } = await import("./types");
  writeFileSync(file, "");
  await expect(getProvider("crypto").getQuotes([instrument("btc")])).rejects.toBeInstanceOf(ProviderError);
  rmSync(file);
  await expect(getProvider("crypto").getQuotes([instrument("btc")])).resolves.toHaveLength(1);
});

test("without MARKET_PROVIDER the real providers are used", async () => {
  vi.stubEnv("MARKET_PROVIDER", "");
  const { getProvider } = await import("./router");
  expect(getProvider("crypto").id).toBe("coingecko");
});
