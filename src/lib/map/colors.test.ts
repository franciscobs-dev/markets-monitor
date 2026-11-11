import { buildCountryChanges, colorForChange, LEGEND_STEPS } from "./colors";
import { instrumentOf, quoteOf } from "@/test-utils";

const index = (id: string, country: string | null) => instrumentOf(id, { assetClass: "index", country });

test("colorForChange(undefined) is the neutral colour", () => expect(colorForChange(undefined)).toBe("--map-none"));
test("colorForChange(-2.5) is the strongest down step", () => expect(colorForChange(-2.5)).toBe("--map-d3"));
test("colorForChange(0) is the zero step", () => expect(colorForChange(0)).toBe("--map-0"));
test("colorForChange(1) is the second up step", () => expect(colorForChange(1)).toBe("--map-u2"));

test.each([
  [-2, "--map-d3"], [-1.99, "--map-d2"], [-1, "--map-d2"], [-0.99, "--map-d1"], [-0.01, "--map-d1"],
  [0.01, "--map-u1"], [0.99, "--map-u1"], [1.99, "--map-u2"], [2, "--map-u3"], [9, "--map-u3"],
])("colorForChange(%s) is %s", (value, expected) => expect(colorForChange(value)).toBe(expected));

test("a value that is not a number is neutral", () => expect(colorForChange(Number.NaN)).toBe("--map-none"));

test("the legend has seven steps, from strongest fall to strongest rise", () => {
  expect(LEGEND_STEPS.map((s) => s.color)).toEqual(["--map-d3", "--map-d2", "--map-d1", "--map-0", "--map-u1", "--map-u2", "--map-u3"]);
  expect(LEGEND_STEPS.map((s) => s.label)).toEqual(["≤ −2%", "−2 a −1%", "−1 a 0%", "0%", "0 a +1%", "+1 a +2%", "≥ +2%"]);
});

test("buildCountryChanges maps country code to changePct", () => {
  const quotes = new Map([["a", quoteOf("a", { changePct: 1.2 })], ["b", quoteOf("b", { changePct: -0.4 })]]);
  expect(buildCountryChanges([index("a", "US"), index("b", "DE")], quotes)).toEqual({
    US: { changePct: 1.2, instrumentId: "a", name: "A", asOf: "2026-11-10T15:04:00.000Z", stale: false },
    DE: { changePct: -0.4, instrumentId: "b", name: "B", asOf: "2026-11-10T15:04:00.000Z", stale: false },
  });
});

test("buildCountryChanges skips indices without a quote", () => {
  expect(buildCountryChanges([index("a", "US")], new Map())).toEqual({});
});

test("buildCountryChanges uses the first index for a country with several", () => {
  const quotes = new Map([["a", quoteOf("a", { changePct: 1 })], ["b", quoteOf("b", { changePct: 2 })]]);
  expect(buildCountryChanges([index("a", "US"), index("b", "US")], quotes).US.instrumentId).toBe("a");
});

test("buildCountryChanges falls to the next index of a country when the first has no quote", () => {
  const quotes = new Map([["b", quoteOf("b", { changePct: 2 })]]);
  expect(buildCountryChanges([index("a", "US"), index("b", "US")], quotes).US.instrumentId).toBe("b");
});

test("buildCountryChanges ignores instruments without a country", () => {
  expect(buildCountryChanges([index("a", null)], new Map([["a", quoteOf("a")]]))).toEqual({});
});
