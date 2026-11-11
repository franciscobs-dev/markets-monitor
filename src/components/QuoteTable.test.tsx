import { screen, waitFor, within } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { useSWRConfig } from "swr";
import { instrumentOf, mockFetch, quoteOf, renderWithProviders } from "@/test-utils";
import { QuoteTable } from "./QuoteTable";
import { Panel } from "./Panel";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));
afterEach(() => vi.unstubAllGlobals());

const btc = instrumentOf("btc", { name: "Bitcoin" });
const eth = instrumentOf("eth", { name: "Ethereum" });
const rowOf = (name: string) => screen.getByRole("link", { name }).closest("tr")!;

test("renders price, signed change and time for each instrument", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc", { price: 73729, change: 1021.7, changePct: 1.37 })] } }) });
  renderWithProviders(<QuoteTable instruments={[btc]} now={new Date("2026-11-10T18:00:00Z")} timeZone="UTC" />);
  const row = await waitFor(() => { const r = rowOf("Bitcoin"); expect(r).toHaveTextContent("73 729,00"); return r; });
  expect(row).toHaveTextContent("+1 021,70");
  expect(row).toHaveTextContent("+1,37%");
  expect(row).toHaveTextContent("15:04");
  expect(screen.getByRole("link", { name: "Bitcoin" })).toHaveAttribute("href", "/ativo/btc");
});

test("positive change has '+' and the up class; negative has '−' and the down class", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc", { changePct: 2 }), quoteOf("eth", { change: -3, changePct: -2 })] } }) });
  renderWithProviders(<QuoteTable instruments={[btc, eth]} />);
  const up = await screen.findByText("+2,00%");
  const down = await screen.findByText("−2,00%");
  expect(up).toHaveClass("text-up");
  expect(down).toHaveClass("text-down");
});

test("instrument without a quote shows 'indisponível'", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc")] } }) });
  renderWithProviders(<QuoteTable instruments={[btc, eth]} />);
  await waitFor(() => expect(rowOf("Ethereum")).toHaveTextContent("indisponível"));
  expect(rowOf("Bitcoin")).not.toHaveTextContent("indisponível");
});

test("delayed quote shows the 'atrasado' label", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc", { delayed: true }), quoteOf("eth")] } }) });
  renderWithProviders(<QuoteTable instruments={[btc, eth]} />);
  await waitFor(() => expect(rowOf("Bitcoin")).toHaveTextContent("atrasado"));
  expect(rowOf("Ethereum")).not.toHaveTextContent("atrasado");
});

test("stale quote shows a warning with accessible text", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc", { stale: true }), quoteOf("eth")] } }) });
  renderWithProviders(<QuoteTable instruments={[btc, eth]} />);
  await waitFor(() => expect(within(rowOf("Bitcoin")).getByText("Dado desatualizado")).toBeInTheDocument());
  expect(within(rowOf("Ethereum")).queryByText("Dado desatualizado")).toBeNull();
});

test("numeric cells are right-aligned with tabular-nums", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc")] } }) });
  renderWithProviders(<QuoteTable instruments={[btc]} />);
  const cell = (await screen.findByText("100,00")).closest("td");
  expect(cell).toHaveClass("num");
});

test("shows skeleton rows while loading and an error message when the request fails", async () => {
  mockFetch({ "/api/quotes": () => ({ status: 500, body: {} }) });
  renderWithProviders(<QuoteTable instruments={[btc]} />);
  expect(screen.getByRole("table")).toHaveAttribute("aria-busy", "true");
  expect(await screen.findByText("Não foi possível carregar as cotações.")).toBeInTheDocument();
  expect(rowOf("Bitcoin")).toHaveTextContent("indisponível");
});

test("rates are shown as percentages", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("us10y", { price: 4.88 })] } }) });
  renderWithProviders(<QuoteTable instruments={[instrumentOf("us10y", { name: "US 10Y", assetClass: "rate" })]} />);
  expect(await screen.findByText("4,88%")).toBeInTheDocument();
});

test("the remove button calls onRemove with the instrument id", async () => {
  mockFetch({ "/api/quotes": () => ({ body: { quotes: [quoteOf("btc")] } }) });
  const onRemove = vi.fn();
  renderWithProviders(<QuoteTable instruments={[btc]} onRemove={onRemove} />);
  await userEvent.click(screen.getByRole("button", { name: "Remover Bitcoin" }));
  expect(onRemove).toHaveBeenCalledWith("btc");
});

test("Panel shows a retry button when a child throws", async () => {
  const spy = vi.spyOn(console, "error").mockImplementation(() => {});
  let broken = true;
  const Child = () => { if (broken) throw new Error("boom"); return <p>recovered</p>; };
  renderWithProviders(<Panel title="Mercados"><Child /></Panel>);
  expect(screen.getByRole("heading", { name: "Mercados" })).toBeInTheDocument();
  expect(screen.getByText("Não foi possível mostrar este painel.")).toBeInTheDocument();
  broken = false;
  await userEvent.click(screen.getByRole("button", { name: "Tentar de novo" }));
  expect(screen.getByText("recovered")).toBeInTheDocument();
  spy.mockRestore();
});

test("when refreshing fails, the old figures stay but are marked out of date and the error is shown", async () => {
  let ok = true;
  mockFetch({ "/api/quotes": () => (ok ? { body: { quotes: [quoteOf("btc")] } } : { status: 500, body: {} }) });
  // A button that makes SWR ask again, standing in for the polling timer.
  const Revalidate = () => {
    const { mutate } = useSWRConfig();
    return <button onClick={() => mutate(() => true)}>revalidate</button>;
  };
  renderWithProviders(<><QuoteTable instruments={[btc]} /><Revalidate /></>);
  await screen.findByText("100,00");
  ok = false;
  await userEvent.click(screen.getByRole("button", { name: "revalidate" }));
  expect(await screen.findByText("Não foi possível carregar as cotações.")).toBeInTheDocument();
  expect(within(rowOf("Bitcoin")).getByText("Dado desatualizado")).toBeInTheDocument();
  expect(rowOf("Bitcoin")).toHaveTextContent("100,00");
});
