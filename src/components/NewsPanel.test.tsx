import { act, screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderWithProviders } from "@/test-utils";
import { NewsList } from "./NewsList";
import { NewsPanel } from "./NewsPanel";

const NOW = Date.now();
const ago = (m: number) => new Date(NOW - m * 60_000).toISOString();
const view = (id: string, title: string, extra: Record<string, unknown> = {}) => ({
  id, title, url: `https://news.test/${id}`, source: "BBC Business", publishedAt: ago(10),
  regions: ["europe"], assetClasses: ["rate"], instrumentIds: [], breaking: false, sourceCount: 1, sources: ["BBC Business"], ...extra,
});

let calls: string[];
let body: unknown;
let status = 200;

beforeEach(() => {
  status = 200;
  body = {
    items: [
      view("1", "ECB signals December rate cut", { breaking: true, publishedAt: ago(5) }),
      view("2", "Oil jumps as OPEC+ extends cuts", { regions: ["mea"], assetClasses: ["commodity"], sourceCount: 3, sources: ["a", "b", "c"], publishedAt: ago(130) }),
    ],
    sources: [
      { id: "bbc", name: "BBC Business", ok: true, fetchedAt: ago(1) },
      { id: "gdelt", name: "GDELT", ok: false, fetchedAt: null },
    ],
  };
  calls = mockFetch({ "/api/news": () => ({ status, body }) });
});
afterEach(() => vi.unstubAllGlobals());

test("lists headlines as links that open in a new tab, safely", async () => {
  renderWithProviders(<NewsPanel />);
  const link = await screen.findByRole("link", { name: /ECB signals December rate cut/ });
  expect(link).toHaveAttribute("href", "https://news.test/1");
  expect(link).toHaveAttribute("target", "_blank");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});

test("shows source, relative time, tags and the breaking badge", async () => {
  renderWithProviders(<NewsPanel />);
  const first = (await screen.findByRole("link", { name: /ECB signals/ })).closest("li")!;
  expect(first).toHaveTextContent("BBC Business");
  expect(first).toHaveTextContent("há 5 min");
  expect(first).toHaveTextContent("Europa");
  expect(first).toHaveTextContent("Taxa de juro");
  expect(within(first).getByText("Última hora", { selector: "span" })).toBeInTheDocument();
  const second = screen.getByRole("link", { name: /Oil jumps/ }).closest("li")!;
  expect(within(second).queryByText("Última hora", { selector: "span" })).toBeNull();
  expect(second).toHaveTextContent("há 2 h");
});

test("starts on the latest view; the hot tab asks for hot and shows source counts", async () => {
  renderWithProviders(<NewsPanel />);
  await screen.findByRole("link", { name: /ECB signals/ });
  expect(calls[0]).toBe("/api/news?view=latest&limit=40");
  expect(screen.getByRole("tab", { name: "Última hora" })).toHaveAttribute("aria-selected", "true");
  await userEvent.click(screen.getByRole("tab", { name: "Mais quentes" }));
  await waitFor(() => expect(calls).toContain("/api/news?view=hot&limit=40"));
  expect(await screen.findByText("3 fontes")).toBeInTheDocument();
});

test("region and class filters are sent to the API", async () => {
  renderWithProviders(<NewsPanel />);
  await screen.findByRole("link", { name: /ECB signals/ });
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Região" }), "europe");
  await userEvent.selectOptions(screen.getByRole("combobox", { name: "Classe" }), "rate");
  await waitFor(() => expect(calls).toContain("/api/news?view=latest&region=europe&class=rate&limit=40"));
});

test("names the sources that did not answer", async () => {
  renderWithProviders(<NewsPanel />);
  expect(await screen.findByText(/Sem resposta de:/)).toHaveTextContent("GDELT");
  expect(screen.getByText(/Sem resposta de:/)).not.toHaveTextContent("BBC Business");
});

test("an empty result shows the empty state", async () => {
  body = { items: [], sources: [] };
  renderWithProviders(<NewsPanel />);
  expect(await screen.findByText("Sem notícias de momento.")).toBeInTheDocument();
});

test("a failed request shows an error", async () => {
  status = 500;
  body = { error: "internal" };
  renderWithProviders(<NewsPanel />);
  expect(await screen.findByText("Não foi possível carregar as notícias.")).toBeInTheDocument();
});

test("a link that is not http(s) is never rendered as a link", async () => {
  body = { items: [view("x", "Injected", { url: "javascript:alert(1)" })], sources: [] };
  renderWithProviders(<NewsPanel />);
  expect(await screen.findByText("Injected")).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: /Injected/ })).toBeNull();
});

test("NewsList for an instrument asks for that instrument's news", async () => {
  renderWithProviders(<NewsList instrument="btc" limit={10} />);
  await screen.findByRole("link", { name: /ECB signals/ });
  expect(calls).toEqual(["/api/news?view=latest&instrument=btc&limit=10"]);
});

test("relative times move on even when the data does not change", async () => {
  vi.useFakeTimers({ shouldAdvanceTime: true });
  renderWithProviders(<NewsList />);
  const first = (await screen.findByRole("link", { name: /ECB signals/ })).closest("li")!;
  expect(first).toHaveTextContent("há 5 min");
  vi.setSystemTime(Date.now() + 60 * 60_000);
  await act(async () => { await vi.advanceTimersByTimeAsync(61_000); });
  expect(first).toHaveTextContent("há 1 h");
  vi.useRealTimers();
});

test("when every source is down, the time of the last collection is shown", async () => {
  body = {
    items: [view("1", "Old headline", { publishedAt: ago(200) })],
    sources: [
      { id: "a", name: "A", ok: false, fetchedAt: "2026-11-11T08:15:00.000Z" },
      { id: "b", name: "B", ok: false, fetchedAt: null },
    ],
  };
  renderWithProviders(<NewsList />);
  expect(await screen.findByText(/Última recolha/)).toHaveTextContent(/\d{1,2}:\d{2}|\d{1,2} \w{3}/);
});

test("the breaking badge is part of the link's name, and hot sources are readable", async () => {
  renderWithProviders(<NewsPanel />);
  expect(await screen.findByRole("link", { name: /Última hora.*ECB signals/ })).toBeInTheDocument();
  await userEvent.click(screen.getByRole("tab", { name: "Mais quentes" }));
  expect(await screen.findByText(/3 fontes/)).toBeInTheDocument();
  expect(screen.getByText("a, b, c")).toBeInTheDocument();
});
