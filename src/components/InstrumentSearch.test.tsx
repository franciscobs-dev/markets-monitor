import { act, fireEvent, screen } from "@testing-library/react";
import { instrumentOf, mockFetch, renderWithProviders } from "@/test-utils";
import { InstrumentSearch } from "./InstrumentSearch";

let calls: string[];
let results = Array.from({ length: 12 }, (_, n) => instrumentOf(`coin-${n}`, { name: `Coin ${n}` }));

beforeEach(() => {
  vi.useFakeTimers();
  results = Array.from({ length: 12 }, (_, n) => instrumentOf(`coin-${n}`, { name: `Coin ${n}` }));
  calls = mockFetch({ "/api/instruments": () => ({ body: { instruments: results } }) });
});
afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

// fireEvent is synchronous, so it works with the fake clock that controls the debounce.
const type = (input: HTMLElement, value: string) => fireEvent.change(input, { target: { value } });
const press = (input: HTMLElement, ...keys: string[]) => keys.forEach((key) => fireEvent.keyDown(input, { key }));
const settle = (ms: number) => act(async () => { await vi.advanceTimersByTimeAsync(ms); });

function setup(onSelect = vi.fn()) {
  renderWithProviders(<InstrumentSearch label="Pesquisar ativos" placeholder="Pesquisar ativos…" onSelect={onSelect} />);
  return { input: screen.getByRole("combobox", { name: "Pesquisar ativos" }), onSelect };
}

test("does not request before 250 ms of inactivity", async () => {
  const { input } = setup();
  type(input, "coi");
  await settle(249);
  expect(calls).toEqual([]);
  await settle(1);
  expect(calls).toEqual(["/api/instruments?q=coi"]);
});

test("shows at most 8 results", async () => {
  const { input } = setup();
  type(input, "coin");
  await settle(250);
  expect(screen.getAllByRole("option")).toHaveLength(8);
});

test("arrow keys move the active option and Enter selects it", async () => {
  const { input, onSelect } = setup();
  type(input, "coin");
  await settle(250);
  press(input, "ArrowDown", "ArrowDown", "ArrowUp", "ArrowDown");
  expect(screen.getByRole("option", { name: /Coin 1/ })).toHaveAttribute("aria-selected", "true");
  expect(input).toHaveAttribute("aria-activedescendant", screen.getByRole("option", { name: /Coin 1/ }).id);
  press(input, "Enter");
  expect(onSelect).toHaveBeenCalledWith(results[1]);
  expect(input).toHaveValue("");
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("clicking an option selects it", async () => {
  const { input, onSelect } = setup();
  type(input, "coin");
  await settle(250);
  fireEvent.mouseDown(screen.getByRole("option", { name: /Coin 3/ }));
  expect(onSelect).toHaveBeenCalledWith(results[3]);
});

test("Escape closes the list", async () => {
  const { input } = setup();
  type(input, "coin");
  await settle(250);
  expect(input).toHaveAttribute("aria-expanded", "true");
  press(input, "Escape");
  expect(screen.queryByRole("listbox")).toBeNull();
  expect(input).toHaveAttribute("aria-expanded", "false");
});

test("shows a 'sem resultados' message for an empty result", async () => {
  results = [];
  const { input } = setup();
  type(input, "zzz");
  await settle(250);
  expect(screen.getByText("sem resultados")).toBeInTheDocument();
});

test("a blank query makes no request and shows no list", async () => {
  const { input } = setup();
  type(input, "   ");
  await settle(300);
  expect(calls).toEqual([]);
  expect(screen.queryByRole("listbox")).toBeNull();
});

test("the answer to an older query does not replace a newer one", async () => {
  const { input } = setup();
  type(input, "coin");
  await settle(250);
  type(input, "");
  await settle(300);
  expect(screen.queryByRole("listbox")).toBeNull();
});
