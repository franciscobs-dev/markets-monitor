import catalog from "../../../data/catalog.json";
import { PROVIDER_FOR_CLASS } from "./config";
import type { Instrument } from "./types";

const instruments = catalog as Instrument[];

test("ids are unique lowercase slugs", () => {
  const ids = instruments.map((i) => i.id);
  expect(new Set(ids).size).toBe(ids.length);
  ids.forEach((id) => expect(id).toMatch(/^[a-z0-9-]+$/));
});

test("every instrument has a symbol for its provider", () => {
  instruments.forEach((i) =>
    expect(i.symbols[PROVIDER_FOR_CLASS[i.assetClass]]).toBeTruthy(),
  );
});

test("indices have a country and an exchange", () => {
  instruments
    .filter((i) => i.assetClass === "index")
    .forEach((i) => {
      expect(i.country).toMatch(/^[A-Z]{2}$/);
      expect(i.exchange).toBeTruthy();
    });
});
