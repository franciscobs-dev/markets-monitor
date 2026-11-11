import { render, type RenderOptions } from "@testing-library/react";
import type { ReactElement, ReactNode } from "react";
import { SWRConfig } from "swr";
import { I18nProvider } from "@/i18n";
import type { PublicInstrument } from "@/lib/api/handlers";
import type { Quote } from "@/lib/market/types";

/** Wraps a component with the providers it needs, with an empty SWR cache per test. */
export function Providers({ children }: { children: ReactNode }) {
  return (
    <SWRConfig value={{ provider: () => new Map(), dedupingInterval: 0 }}>
      <I18nProvider initialLocale="pt">{children}</I18nProvider>
    </SWRConfig>
  );
}

export const renderWithProviders = (ui: ReactElement, options?: RenderOptions) =>
  render(ui, { wrapper: Providers, ...options });

export const instrumentOf = (id: string, overrides: Partial<PublicInstrument> = {}): PublicInstrument => ({
  id, name: id.toUpperCase(), assetClass: "crypto", country: null, currency: "USD", exchange: null, ...overrides,
});

export const quoteOf = (instrumentId: string, overrides: Partial<Quote> = {}): Quote => ({
  instrumentId, price: 100, change: 1.5, changePct: 1.52, asOf: "2026-11-10T15:04:00.000Z", delayed: false, stale: false, ...overrides,
});

/** Replaces global fetch with a router over URL prefixes; returns the requested URLs. */
export function mockFetch(routes: Record<string, (url: URL) => { status?: number; body: unknown }>) {
  const calls: string[] = [];
  vi.stubGlobal("fetch", async (input: RequestInfo | URL) => {
    const url = new URL(String(input), "http://localhost");
    calls.push(url.pathname + url.search);
    const match = Object.keys(routes).find((prefix) => url.pathname.startsWith(prefix));
    if (!match) return new Response("{}", { status: 404 });
    const { status = 200, body } = routes[match](url);
    return Response.json(body, { status });
  });
  return calls;
}
