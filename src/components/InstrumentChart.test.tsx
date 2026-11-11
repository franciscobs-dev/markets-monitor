import { screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { mockFetch, renderWithProviders } from "@/test-utils";
import { InstrumentChart } from "./InstrumentChart";

const drawn = vi.hoisted(() => ({ series: [] as { time: string; value: number }[][] }));
vi.mock("./ChartCanvas", () => ({
  default: ({ points }: { points: { time: string; value: number }[] }) => {
    drawn.series.push(points);
    return <div data-testid="chart" />;
  },
}));
vi.mock("next/dynamic", () => ({
  default: (loader: () => Promise<{ default: React.ComponentType<Record<string, unknown>> }>) => {
    const Lazy = (props: Record<string, unknown>) => {
      const [Component, setComponent] = React.useState<React.ComponentType<Record<string, unknown>> | null>(null);
      React.useEffect(() => { loader().then((m) => setComponent(() => m.default)); }, []);
      return Component ? <Component {...props} /> : null;
    };
    return Lazy;
  },
}));
import React from "react";

const candles = [
  { time: "2026-11-09", open: 1, high: 2, low: 1, close: 1.5 },
  { time: "2026-11-10", open: 1.5, high: 2, low: 1, close: 1.8 },
];
let calls: string[];
let reply: () => { status?: number; body: unknown };

beforeEach(() => {
  drawn.series = [];
  reply = () => ({ body: { candles } });
  calls = mockFetch({ "/api/history": () => reply() });
});
afterEach(() => vi.unstubAllGlobals());

test("requests history with range 1Y by default", async () => {
  renderWithProviders(<InstrumentChart instrumentId="btc" />);
  expect(await screen.findByTestId("chart")).toBeInTheDocument();
  expect(calls).toEqual(["/api/history?id=btc&range=1Y"]);
  expect(screen.getByRole("radio", { name: "1A" })).toBeChecked();
});

test("draws the closing prices", async () => {
  renderWithProviders(<InstrumentChart instrumentId="btc" />);
  await screen.findByTestId("chart");
  expect(drawn.series.at(-1)).toEqual([{ time: "2026-11-09", value: 1.5 }, { time: "2026-11-10", value: 1.8 }]);
});

test("selecting 5A requests range 5Y", async () => {
  renderWithProviders(<InstrumentChart instrumentId="btc" />);
  await screen.findByTestId("chart");
  await userEvent.click(screen.getByRole("radio", { name: "5A" }));
  await waitFor(() => expect(calls).toContain("/api/history?id=btc&range=5Y"));
});

test("shows 'histórico indisponível' when the request fails", async () => {
  reply = () => ({ status: 503, body: { error: "unavailable" } });
  renderWithProviders(<InstrumentChart instrumentId="btc" />);
  expect(await screen.findByText("histórico indisponível")).toBeInTheDocument();
  expect(screen.queryByTestId("chart")).toBeNull();
});

test("shows 'histórico indisponível' when candles is empty", async () => {
  reply = () => ({ body: { candles: [] } });
  renderWithProviders(<InstrumentChart instrumentId="btc" />);
  expect(await screen.findByText("histórico indisponível")).toBeInTheDocument();
});
