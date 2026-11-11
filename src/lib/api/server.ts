import "server-only";
import { getUser } from "../auth";
import { getInstruments } from "../market/catalog";
import { getProvider } from "../market/router";
import { createQuoteService } from "../market/service";
import { isOpen, lastClose } from "../market/status";
import { createSupabaseStore } from "../market/store.supabase";
import { createApiHandlers } from "./handlers";

let service: ReturnType<typeof createQuoteService> | undefined;

/** The quote service wired to the real providers, store and exchange hours. */
export function getQuoteService() {
  service ??= createQuoteService({ store: createSupabaseStore(), getProvider, isOpen, lastClose });
  return service;
}

/** API handlers wired to the real session, catalog and quote service. */
export const api = createApiHandlers({ getUser, getInstruments, service: { getQuotes: (i) => getQuoteService().getQuotes(i), getHistory: (i, r) => getQuoteService().getHistory(i, r) } });
