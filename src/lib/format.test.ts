import { formatAsOf, formatChange, formatPct, formatPrice, formatRelative } from "./format";

const now = new Date("2026-11-10T18:00:00Z");

test("formatPct(0.45,'pt') === '+0,45%'", () => expect(formatPct(0.45, "pt")).toBe("+0,45%"));
test("formatPct(-0.45,'en') === '−0.45%'", () => expect(formatPct(-0.45, "en")).toBe("−0.45%"));
test("formatPct(0,'pt') === '0,00%'", () => expect(formatPct(0, "pt")).toBe("0,00%"));
test("a value that rounds to zero has no sign", () => expect(formatPct(-0.001, "en")).toBe("0.00%"));

test("formatChange always carries a sign, except for zero", () => {
  expect(formatChange(1.234, "pt", 100)).toBe("+1,23");
  expect(formatChange(-1.234, "en", 100)).toBe("−1.23");
  expect(formatChange(0, "en", 100)).toBe("0.00");
});

test("formatChange uses the decimals of its price: four below 10, two from 10 up", () => {
  expect(formatChange(0.0021, "en", 1.1214)).toBe("+0.0021");
  expect(formatChange(-0.46, "en", 32.15)).toBe("−0.46");
});

test("formatPrice uses two decimals from 10 up and four below", () => {
  expect(formatPrice(749.91998, "en")).toBe("749.92");
  expect(formatPrice(1.1214, "pt")).toBe("1,1214");
  expect(formatPrice(73729, "en")).toBe("73,729.00");
});

test("formatPrice shows rates as a percentage", () => {
  expect(formatPrice(4.88, "pt", "rate")).toBe("4,88%");
});

test("formatAsOf same day shows HH:mm", () => {
  expect(formatAsOf("2026-11-10T15:04:00Z", "pt", now, "UTC")).toBe("15:04");
});

test("formatAsOf previous day shows day and month", () => {
  expect(formatAsOf("2026-11-09T00:00:00Z", "pt", now, "UTC")).toBe("9 nov");
  expect(formatAsOf("2026-11-09T00:00:00Z", "en", now, "UTC")).toBe("Nov 9");
});

test("formatAsOf of an invalid date is a dash", () => {
  expect(formatAsOf("not a date", "en", now, "UTC")).toBe("—");
});

test("a date-only value shows its own calendar date in every time zone, never a time", () => {
  const sameDay = new Date("2026-11-09T12:00:00Z");
  for (const zone of ["America/New_York", "Europe/Lisbon", "Asia/Tokyo", "UTC"]) {
    expect(formatAsOf("2026-11-09T00:00:00.000Z", "en", sameDay, zone, true)).toBe("Nov 9");
  }
  expect(formatAsOf("2026-11-09T00:00:00.000Z", "pt", sameDay, "Europe/Lisbon", true)).toBe("9 nov");
});

test("formatRelative: just now, minutes, hours, then the date", () => {
  const at = new Date("2026-11-11T12:00:00Z");
  expect(formatRelative("2026-11-11T11:59:40Z", "pt", at)).toBe("agora");
  expect(formatRelative("2026-11-11T11:59:40Z", "en", at)).toBe("just now");
  expect(formatRelative("2026-11-11T11:55:00Z", "pt", at)).toBe("há 5 min");
  expect(formatRelative("2026-11-11T09:00:00Z", "pt", at)).toBe("há 3 h");
  expect(formatRelative("2026-11-11T11:55:00Z", "en", at)).toBe("5 min ago");
  expect(formatRelative("2026-11-09T09:00:00Z", "pt", at, "UTC")).toBe("9 nov");
  expect(formatRelative("bad", "pt", at)).toBe("—");
});

test("formatRelative of a time slightly in the future is 'just now'", () => {
  expect(formatRelative("2026-11-11T12:00:30Z", "en", new Date("2026-11-11T12:00:00Z"))).toBe("just now");
});
