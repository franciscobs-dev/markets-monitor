import "server-only";
import { getUser } from "../auth";
import { loadFakeLayer } from "../geo/fake";
import { fetchLayer } from "../geo/fetch";
import { createGeoHandler } from "./geo";

function wiring() {
  // End-to-end tests replace the live feeds with deterministic points.
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  return createGeoHandler({ getUser, load: fake ? loadFakeLayer : (layer, range) => fetchLayer(layer, range) });
}

let handler: ReturnType<typeof wiring> | undefined;

/** GET /api/geo with the real session and feeds. */
export const geoHandler = (request: Request) => (handler ??= wiring())(request);
