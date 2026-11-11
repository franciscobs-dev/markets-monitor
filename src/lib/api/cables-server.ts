import "server-only";
import { getUser } from "../auth";
import { fetchCables } from "../geo/cables";
import { createCablesHandler } from "./cables";

function wiring() {
  const fake = process.env.MARKET_PROVIDER === "fake";
  if (fake && process.env.NODE_ENV === "production") {
    throw new Error("MARKET_PROVIDER=fake is not allowed in production");
  }
  const load = fake
    ? async () => ({
        type: "FeatureCollection" as const,
        features: [{ type: "Feature" as const, properties: { id: "test-cable", name: "Test Cable", color: "#4aa3df" },
          geometry: { type: "LineString" as const, coordinates: [[-9, 38.7], [-74, 40.7]] } }],
      })
    : () => fetchCables();
  return createCablesHandler({ getUser, load });
}

let handler: ReturnType<typeof wiring> | undefined;

/** GET /api/geo/cables with the real session and TeleGeography's map. */
export const cablesHandler = () => (handler ??= wiring())();
