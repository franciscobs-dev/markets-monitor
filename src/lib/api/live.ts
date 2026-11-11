import { TV_CHANNELS } from "../live/channels";

/** Live status is looked up at most this often. */
export const LIVE_TTL_MS = 10 * 60_000;
const CONCURRENCY = 8;
const TIMEOUT_MS = 8_000;

export type LiveStatus = { live: boolean; videoId: string | null };

export type LiveApiDeps = {
  getUser: () => Promise<{ id: string } | null>;
  /** Looks up one YouTube channel; null when the lookup itself failed. */
  check: (channelId: string) => Promise<LiveStatus | null>;
  now?: () => Date;
};

const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });

/** Reads a channel's /live page: whether it is live now and the video it plays. */
export function parseLivePage(html: string): LiveStatus {
  const live = /"isLiveNow":true/.test(html) || /"isLive":true/.test(html);
  const video = /<link rel="canonical" href="https:\/\/www\.youtube\.com\/watch\?v=([\w-]{11})"/.exec(html)?.[1] ?? null;
  const blocked = /"playableInEmbed":false/.test(html);
  return { live: live && !!video && !blocked, videoId: live && !blocked ? video : null };
}

/** Fetches one channel's /live page from YouTube. */
export async function checkChannel(channelId: string, fetchFn: typeof fetch = fetch): Promise<LiveStatus | null> {
  try {
    const response = await fetchFn(`https://www.youtube.com/channel/${channelId}/live`, {
      headers: {
        "user-agent": "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130 Safari/537.36",
        "accept-language": "en-US,en;q=0.9",
        cookie: "CONSENT=YES+cb; SOCS=CAI",
      },
      signal: AbortSignal.timeout(TIMEOUT_MS),
      cache: "no-store",
    });
    if (!response.ok) return null;
    return parseLivePage(await response.text());
  } catch {
    return null;
  }
}

/**
 * GET /api/live: for every TV channel, whether it is live and which video it
 * plays, looked up on YouTube at most every 10 minutes. Channels whose lookup
 * failed are left out, and the player falls back to the channel's live slot.
 */
export function createLiveHandler(deps: LiveApiDeps) {
  const now = deps.now ?? (() => new Date());
  let cache: { channels: Record<string, LiveStatus>; fetchedAt: Date } | null = null;
  let pending: Promise<void> | undefined;

  const refresh = async () => {
    const channels: Record<string, LiveStatus> = {};
    const queue = [...TV_CHANNELS];
    await Promise.all(Array.from({ length: CONCURRENCY }, async () => {
      for (let ch = queue.shift(); ch; ch = queue.shift()) {
        const status = await deps.check(ch.channelId);
        if (status) channels[ch.id] = status;
      }
    }));
    cache = { channels, fetchedAt: now() };
  };

  return async (): Promise<Response> => {
    try {
      if (!(await deps.getUser())) return json({ error: "unauthorized" }, 401);
      const fresh = cache && now().getTime() - cache.fetchedAt.getTime() < LIVE_TTL_MS;
      if (!fresh) await (pending ??= refresh().finally(() => { pending = undefined; }));
      return json({ channels: cache?.channels ?? {}, fetchedAt: cache?.fetchedAt.toISOString() ?? null });
    } catch (error) {
      console.error("[api] live failed", error);
      return json({ error: "internal" }, 500);
    }
  };
}
