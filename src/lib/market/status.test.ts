// @vitest-environment node
import catalog from "../../../data/catalog.json";
import { EXCHANGES, getStatuses, isOpen, lastClose } from "./status";

const utc = (iso: string) => new Date(`${iso}Z`);

test("NYSE open at 15:00 UTC on a Wednesday in January", () => {
  expect(isOpen("US", utc("2026-01-14T15:00:00"))).toBe(true);
});

test("NYSE closed at 22:00 UTC on a Wednesday in January", () => {
  expect(isOpen("US", utc("2026-01-14T22:00:00"))).toBe(false);
});

test("NYSE closed on Saturday", () => {
  expect(isOpen("US", utc("2026-01-17T15:00:00"))).toBe(false);
});

test("NYSE opens one hour earlier in UTC during US daylight time", () => {
  expect(isOpen("US", utc("2026-01-14T13:45:00"))).toBe(false); // 08:45 EST
  expect(isOpen("US", utc("2026-07-15T13:45:00"))).toBe(true); // 09:45 EDT
});

test("open at the opening minute, closed at the closing minute", () => {
  expect(isOpen("US", utc("2026-01-14T14:29:00"))).toBe(false);
  expect(isOpen("US", utc("2026-01-14T14:30:00"))).toBe(true);
  expect(isOpen("US", utc("2026-01-14T20:59:00"))).toBe(true);
  expect(isOpen("US", utc("2026-01-14T21:00:00"))).toBe(false);
});

test("null exchange is always open", () => {
  expect(isOpen(null, utc("2026-01-17T03:00:00"))).toBe(true);
});

test("an unknown exchange is treated as open, so its quotes keep refreshing", () => {
  expect(isOpen("NOPE", utc("2026-01-17T03:00:00"))).toBe(true);
});

test("lastClose on a Monday morning is the previous Friday close", () => {
  expect(lastClose("US", utc("2026-01-19T10:00:00"))).toEqual(utc("2026-01-16T21:00:00"));
});

test("lastClose during a session is the previous trading day's close", () => {
  expect(lastClose("US", utc("2026-01-14T15:00:00"))).toEqual(utc("2026-01-13T21:00:00"));
});

test("lastClose after the close is the same day's close", () => {
  expect(lastClose("US", utc("2026-07-15T23:00:00"))).toEqual(utc("2026-07-15T20:00:00"));
});

test("every exchange in the catalog exists in EXCHANGES", () => {
  const used = new Set(catalog.map((i) => i.exchange).filter((e): e is string => e !== null));
  used.forEach((exchange) => expect(EXCHANGES[exchange]).toBeDefined());
});

test("getStatuses lists every exchange with its state", () => {
  const statuses = getStatuses(utc("2026-01-14T15:00:00"));
  expect(statuses).toHaveLength(Object.keys(EXCHANGES).length);
  expect(statuses.find((s) => s.exchange === "US")).toEqual({ exchange: "US", name: EXCHANGES.US.name, open: true });
  expect(statuses.find((s) => s.exchange === "TSE")?.open).toBe(false); // 00:00 in Tokyo
});
