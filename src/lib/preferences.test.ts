// @vitest-environment node
vi.mock("next/headers", () => ({ headers: async () => new Headers(), cookies: async () => ({ getAll: () => [] }) }));
import { localeFromHeader } from "./preferences";

test.each([
  ["pt-PT,pt;q=0.9,en;q=0.8", "pt"],
  ["en-US,en;q=0.9", "en"],
  ["fr-FR,en;q=0.8,pt;q=0.5", "en"],
  ["de-DE", "pt"],
  [null, "pt"],
])("localeFromHeader(%s) is %s", (header, expected) => {
  expect(localeFromHeader(header)).toBe(expected);
});
