import { getStatuses } from "../market/status";
import { ASSET_CLASSES, ProviderError, RANGES, type AssetClass, type Candle, type Instrument, type Quote, type Range } from "../market/types";

export const MAX_IDS = 100;
export const MAX_SEARCH_RESULTS = 50;

/** An instrument as sent to the browser: provider symbols stay on the server. */
export type PublicInstrument = Omit<Instrument, "symbols">;

export type ApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  getInstruments: () => Promise<Instrument[]>;
  service: {
    getQuotes: (instruments: Instrument[]) => Promise<Quote[]>;
    getHistory: (instrument: Instrument, range: Range) => Promise<Candle[]>;
  };
  now?: () => Date;
};

const json = (body: unknown, status = 200) =>
  Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** Drops the provider symbols from an instrument. */
export const toPublic = ({ id, name, assetClass, country, currency, exchange }: Instrument): PublicInstrument => ({
  id, name, assetClass, country, currency, exchange,
});

/**
 * The API's request handling, independent of Next.js. Every handler requires
 * a signed-in user and never lets an internal error message reach the client.
 */
export function createApiHandlers(deps: ApiDeps) {
  const now = deps.now ?? (() => new Date());

  const guarded = (handler: (url: URL) => Promise<Response>) => async (request: Request) => {
    try {
      if (!(await deps.getUser())) return json({ error: "unauthorized" }, 401);
      return await handler(new URL(request.url));
    } catch (error) {
      console.error("[api] unexpected error", error);
      return json({ error: "internal" }, 500);
    }
  };

  return {
    quotes: guarded(async (url) => {
      const ids = [
        ...new Set(
          (url.searchParams.get("ids") ?? "").split(",").map((id) => id.trim().toLowerCase()).filter(Boolean),
        ),
      ];
      if (ids.length === 0) return json({ error: "ids is required" }, 400);
      if (ids.length > MAX_IDS) return json({ error: `at most ${MAX_IDS} ids` }, 400);

      const byId = new Map((await deps.getInstruments()).map((i) => [i.id, i]));
      const wanted = ids.map((id) => byId.get(id)).filter((i): i is Instrument => i !== undefined);
      const quotes = wanted.length === 0 ? [] : await deps.service.getQuotes(wanted);
      return json({ quotes });
    }),

    history: guarded(async (url) => {
      const range = url.searchParams.get("range") as Range;
      if (!RANGES.includes(range)) return json({ error: "invalid range" }, 400);
      const id = (url.searchParams.get("id") ?? "").trim().toLowerCase();
      const instrument = (await deps.getInstruments()).find((i) => i.id === id);
      if (!instrument) return json({ error: "unknown instrument" }, 404);
      try {
        return json({ candles: await deps.service.getHistory(instrument, range) });
      } catch (error) {
        if (error instanceof ProviderError) return json({ error: "unavailable" }, 503);
        throw error;
      }
    }),

    instruments: guarded(async (url) => {
      const assetClass = url.searchParams.get("class");
      if (assetClass !== null && !ASSET_CLASSES.includes(assetClass as AssetClass)) {
        return json({ error: "invalid class" }, 400);
      }
      const q = (url.searchParams.get("q") ?? "").trim().toLowerCase();
      let list = await deps.getInstruments();
      if (assetClass) list = list.filter((i) => i.assetClass === assetClass);
      if (q) {
        list = list
          .filter((i) => i.name.toLowerCase().includes(q) || i.id.includes(q))
          .slice(0, MAX_SEARCH_RESULTS);
      }
      return json({ instruments: list.map(toPublic) });
    }),

    status: guarded(async () => json({ statuses: getStatuses(now()) })),
  };
}
