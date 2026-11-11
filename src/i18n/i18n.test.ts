import { en } from "./en";
import { pt } from "./pt";

test("en has exactly the same keys as pt", () => {
  expect(Object.keys(en).sort()).toEqual(Object.keys(pt).sort());
});

test("no translation is empty", () => {
  for (const [key, value] of [...Object.entries(pt), ...Object.entries(en)]) {
    expect(value.trim(), key).not.toBe("");
  }
});
