import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { instrumentOf, mockFetch, quoteOf, renderWithProviders } from "@/test-utils";
import { MarketTabs } from "./MarketTabs";
import { TickerBar } from "./TickerBar";

const nav = vi.hoisted(() => ({ params: new URLSearchParams(), replace: vi.fn() }));
vi.mock("next/navigation", () => ({
  useSearchParams: () => nav.params,
  usePathname: () => "/",
  useRouter: () => ({ replace: nav.replace }),
}));
vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const catalog = [
  instrumentOf("sp500", { name: "S&P 500 (via SPY)", assetClass: "index" }),
  instrumentOf("eurusd", { name: "EUR/USD", assetClass: "forex" }),
  instrumentOf("gold", { name: "Gold (XAU/USD)", assetClass: "commodity" }),
  instrumentOf("us10y", { name: "US Treasury 10Y", assetClass: "rate" }),
  instrumentOf("btc", { name: "Bitcoin", assetClass: "crypto" }),
];

beforeEach(() => {
  nav.params = new URLSearchParams();
  nav.replace.mockClear();
  mockFetch({
    "/api/instruments": () => ({ body: { instruments: catalog } }),
    "/api/quotes": (url) => ({ body: { quotes: url.searchParams.get("ids")!.split(",").map((id) => quoteOf(id)) } }),
  });
});
afterEach(() => vi.unstubAllGlobals());

test("tabs are in the order Índices, Forex, Matérias-primas, Obrigações, Cripto", () => {
  renderWithProviders(<MarketTabs />);
  expect(screen.getAllByRole("tab").map((tab) => tab.textContent)).toEqual(["Índices", "Forex", "Matérias-primas", "Obrigações", "Cripto"]);
});

test("the first tab is selected by default and lists its instruments", async () => {
  renderWithProviders(<MarketTabs />);
  expect(screen.getByRole("tab", { name: "Índices" })).toHaveAttribute("aria-selected", "true");
  expect(await screen.findByRole("link", { name: "S&P 500 (via SPY)" })).toBeInTheDocument();
  expect(screen.queryByRole("link", { name: "Bitcoin" })).toBeNull();
});

test("the tab in ?tab= is selected", async () => {
  nav.params = new URLSearchParams("tab=crypto");
  renderWithProviders(<MarketTabs />);
  expect(screen.getByRole("tab", { name: "Cripto" })).toHaveAttribute("aria-selected", "true");
  expect(await screen.findByRole("link", { name: "Bitcoin" })).toBeInTheDocument();
});

test("an unknown ?tab= falls back to the first tab", () => {
  nav.params = new URLSearchParams("tab=stocks");
  renderWithProviders(<MarketTabs />);
  expect(screen.getByRole("tab", { name: "Índices" })).toHaveAttribute("aria-selected", "true");
});

test("clicking a tab writes it to the URL", async () => {
  renderWithProviders(<MarketTabs />);
  await userEvent.click(screen.getByRole("tab", { name: "Forex" }));
  expect(nav.replace).toHaveBeenCalledWith("/?tab=forex", { scroll: false });
});

test("arrow keys move between tabs", async () => {
  renderWithProviders(<MarketTabs />);
  screen.getByRole("tab", { name: "Índices" }).focus();
  await userEvent.keyboard("{ArrowRight}");
  expect(nav.replace).toHaveBeenLastCalledWith("/?tab=forex", { scroll: false });
  await userEvent.keyboard("{ArrowLeft}{ArrowLeft}");
  expect(nav.replace).toHaveBeenLastCalledWith("/?tab=crypto", { scroll: false });
});

test("the ticker shows each instrument's short name, price and signed change", async () => {
  renderWithProviders(<TickerBar ids={["sp500", "btc", "missing"]} />);
  const item = await waitFor(() => screen.getByRole("link", { name: /S&P 500/ }));
  await waitFor(() => expect(item).toHaveTextContent("100,00"));
  expect(item).toHaveTextContent("+1,52%");
  // The ETF behind an index stays visible, and so does the time of the data.
  expect(item).toHaveTextContent("S&P 500 (via SPY)");
  expect(item.querySelector("time")).toHaveAttribute("datetime", "2026-11-10T15:04:00.000Z");
  expect(item).toHaveAttribute("href", "/ativo/sp500");
  expect(screen.getAllByRole("listitem")).toHaveLength(2);
});

test("the ticker marks an out-of-date quote", async () => {
  vi.unstubAllGlobals();
  mockFetch({
    "/api/instruments": () => ({ body: { instruments: catalog } }),
    "/api/quotes": () => ({ body: { quotes: [quoteOf("btc", { stale: true })] } }),
  });
  renderWithProviders(<TickerBar ids={["btc"]} />);
  const item = await waitFor(() => screen.getByRole("link", { name: /Bitcoin/ }));
  await waitFor(() => expect(item).toHaveTextContent("Dado desatualizado"));
});
