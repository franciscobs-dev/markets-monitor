// @vitest-environment node
import { PROVIDER_FOR_CLASS } from "./config";
import { getProvider } from "./router";
import { ASSET_CLASSES } from "./types";

test.each(ASSET_CLASSES)("%s is served by the provider configured for its class", (assetClass) => {
  expect(getProvider(assetClass).id).toBe(PROVIDER_FOR_CLASS[assetClass]);
});
