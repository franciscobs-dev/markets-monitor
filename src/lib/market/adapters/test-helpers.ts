import { readFileSync } from "node:fs";
import path from "node:path";
import catalog from "../../../../data/catalog.json";
import type { Instrument } from "../types";

export const instrument = (id: string) => (catalog as Instrument[]).find((i) => i.id === id)!;

export const fixture = (name: string) =>
  readFileSync(path.join(process.cwd(), "tests/fixtures", name), "utf8");

type Reply = { status?: number; body: string };

/** A fetch stand-in that records requested URLs and answers from a function. */
export function fakeFetch(reply: (url: string) => Reply) {
  const calls: { url: string; headers: Record<string, string> }[] = [];
  const fn = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const url = String(input);
    calls.push({ url, headers: Object.fromEntries(new Headers(init?.headers).entries()) });
    const { status = 200, body } = reply(url);
    return new Response(body, { status });
  }) as typeof fetch;
  return { fn, calls };
}

export const failingFetch = (async () => {
  throw new TypeError("fetch failed");
}) as unknown as typeof fetch;
