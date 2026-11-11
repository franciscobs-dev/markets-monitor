import "server-only";
import { getUser } from "../auth";
import { checkChannel, createLiveHandler } from "./live";

function wiring() {
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  // End-to-end tests never reach YouTube: every channel falls back to its live slot.
  return createLiveHandler({ getUser, check: fake ? async () => null : (id) => checkChannel(id) });
}

let handler: ReturnType<typeof wiring> | undefined;

/** GET /api/live with the real session and YouTube. */
export const liveHandler = () => (handler ??= wiring())();
