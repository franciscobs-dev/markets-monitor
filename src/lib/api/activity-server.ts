import "server-only";
import { getUser } from "../auth";
import { fetchCountryActivity } from "../geo/gdelt-cloud";
import { createActivityHandler } from "./activity";

function wiring() {
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  const key = process.env.GDELT_API_KEY;
  const load = fake
    ? async () => ({ UA: { events: 31, stories: 420, top: [{ title: "Test event in Ukraine", significance: 0.6 }] } })
    : key
      ? (date: string) => fetchCountryActivity(key, date)
      : null;
  return createActivityHandler({ getUser, load });
}

let handler: ReturnType<typeof wiring> | undefined;

/** GET /api/geo/activity with the real session and GDELT Cloud. */
export const activityHandler = () => (handler ??= wiring())();
