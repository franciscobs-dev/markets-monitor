import { DAILY_BUDGET_SHARE, FAILURE_COOLDOWN_SECONDS, HISTORY_TTL_SECONDS, POST_CLOSE_MARGIN_SECONDS, PROVIDER_CONFIG } from "./config";
import type { CachedQuote, QuoteStore } from "./store";
import { ProviderError, type AssetClass, type Candle, type Instrument, type MarketDataProvider, type ProviderId, type Quote, type Range } from "./types";

export type QuoteServiceDeps = {
  store: QuoteStore;
  getProvider: (assetClass: AssetClass) => MarketDataProvider;
  /** Whether the instrument's exchange is trading; null means a market that never closes. */
  isOpen: (exchange: string | null, now: Date) => boolean;
  /** Most recent close of an exchange at or before `now`. */
  lastClose: (exchange: string, now: Date) => Date;
  now?: () => Date;
};

export type QuoteService = ReturnType<typeof createQuoteService>;

/**
 * Serves quotes and history from the cache, calling a provider only for
 * entries that have expired and only within that provider's request budget.
 * A quote that should have been refreshed but could not be is returned with
 * `stale: true`; a quote that was never obtained is left out.
 */
export function createQuoteService(deps: QuoteServiceDeps) {
  const now = deps.now ?? (() => new Date());
  /** One refresh at a time per provider, so concurrent requests do not pay twice. */
  const queues = new Map<ProviderId, Promise<void>>();

  /** True when the cache entry is older than its TTL and the market could have moved since. */
  function needsRefresh(instrument: Instrument, cached: CachedQuote | undefined, provider: ProviderId, at: Date) {
    if (!cached) return true;
    const age = at.getTime() - cached.fetchedAt.getTime();
    if (age <= PROVIDER_CONFIG[provider].ttlSeconds * 1000) return false;
    const closed = instrument.exchange !== null && !deps.isOpen(instrument.exchange, at);
    if (closed) {
      // The closing value is settled only some time after the close: sources are delayed.
      const settled = deps.lastClose(instrument.exchange!, at).getTime() + POST_CLOSE_MARGIN_SECONDS * 1000;
      if (cached.fetchedAt.getTime() > settled) return false;
    }
    return true;
  }

  /** Units the provider may still be charged right now. */
  async function allowance(provider: ProviderId, at: Date) {
    const { perDay, perMinute } = PROVIDER_CONFIG[provider];
    const used = await deps.store.getUsage(provider, at);
    return Math.max(0, Math.min(perMinute - used.minute, Math.floor(perDay * DAILY_BUDGET_SHARE) - used.day));
  }

  async function refresh(provider: MarketDataProvider, instruments: Instrument[]) {
    const at = now();
    const ids = instruments.map((i) => i.id);
    const [cached, failures] = await Promise.all([deps.store.getCached(ids), deps.store.getFailures(ids)]);
    // An instrument that just failed waits out a cool-down, so a broken source
    // or a dead symbol cannot spend the request budget poll after poll.
    const coolingDown = (id: string) => {
      const failedAt = failures.get(id);
      return failedAt !== undefined && at.getTime() - failedAt.getTime() < FAILURE_COOLDOWN_SECONDS * 1000;
    };
    const due = instruments
      .filter((i) => needsRefresh(i, cached.get(i.id), provider.id, at) && !coolingDown(i.id))
      // Never-fetched first, then the oldest entries.
      .sort((a, b) => (cached.get(a.id)?.fetchedAt.getTime() ?? 0) - (cached.get(b.id)?.fetchedAt.getTime() ?? 0));
    if (due.length === 0) return;

    const available = await allowance(provider.id, at);
    const perSymbol = PROVIDER_CONFIG[provider.id].chargedPerSymbol;
    const batch = perSymbol ? due.slice(0, available) : available >= 1 ? due : [];
    if (batch.length === 0) return;

    // Charged before the call: a failed or slow request still used the provider's quota.
    await deps.store.addUsage(provider.id, perSymbol ? batch.length : 1, at);
    let received = new Set<string>();
    try {
      const quotes = await provider.getQuotes(batch);
      await deps.store.putCached(quotes.map((q) => ({ ...q, stale: false })), at);
      received = new Set(quotes.map((q) => q.instrumentId));
    } catch (error) {
      if (!(error instanceof ProviderError)) console.error(`[market] ${provider.id} failed unexpectedly`, error);
    }
    const missed = batch.filter((i) => !received.has(i.id)).map((i) => i.id);
    if (missed.length > 0) await deps.store.putFailures(missed, at);
  }

  function enqueue(provider: MarketDataProvider, instruments: Instrument[]) {
    const previous = queues.get(provider.id) ?? Promise.resolve();
    const next = previous.then(() => refresh(provider, instruments)).catch((error) => {
      console.error(`[market] refresh of ${provider.id} failed`, error);
    });
    queues.set(provider.id, next);
    return next;
  }

  return {
    async getQuotes(instruments: Instrument[]): Promise<Quote[]> {
      const groups = new Map<MarketDataProvider, Instrument[]>();
      for (const instrument of instruments) {
        const provider = deps.getProvider(instrument.assetClass);
        groups.set(provider, [...(groups.get(provider) ?? []), instrument]);
      }
      await Promise.all([...groups].map(([provider, group]) => enqueue(provider, group)));

      const at = now();
      const cached = await deps.store.getCached(instruments.map((i) => i.id));
      const quotes: Quote[] = [];
      for (const instrument of instruments) {
        const entry = cached.get(instrument.id);
        if (!entry) continue;
        const provider = deps.getProvider(instrument.assetClass).id;
        quotes.push({ ...entry.quote, stale: needsRefresh(instrument, entry, provider, at) });
      }
      return quotes;
    },

    async getHistory(instrument: Instrument, range: Range): Promise<Candle[]> {
      const at = now();
      const key = `history:${instrument.id}:${range}`;
      const cached = await deps.store.getHistory(key);
      if (cached && at.getTime() - cached.fetchedAt.getTime() <= HISTORY_TTL_SECONDS * 1000) return cached.candles;

      const provider = deps.getProvider(instrument.assetClass);
      if ((await allowance(provider.id, at)) < 1) {
        if (cached) return cached.candles;
        throw new ProviderError(`${provider.id} request budget is spent`);
      }
      await deps.store.addUsage(provider.id, 1, at);
      try {
        const candles = await provider.getHistory(instrument, range);
        await deps.store.putHistory(key, candles, at);
        return candles;
      } catch (error) {
        if (cached) return cached.candles;
        throw error instanceof ProviderError ? error : new ProviderError("history request failed");
      }
    },
  };
}
