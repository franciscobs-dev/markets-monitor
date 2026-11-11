import { act, screen, waitFor } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { instrumentOf, mockFetch, quoteOf, renderWithProviders } from "@/test-utils";
import { Watchlist } from "./Watchlist";
import { WatchlistManager } from "./WatchlistManager";

vi.mock("next/link", () => ({ default: ({ href, children, ...rest }: { href: string; children: React.ReactNode }) => <a href={href} {...rest}>{children}</a> }));

const btc = instrumentOf("btc", { name: "Bitcoin" });
const eth = instrumentOf("eth", { name: "Ethereum" });

const db = vi.hoisted(() => ({
  lists: [] as { id: string; name: string; position: number }[],
  items: {} as Record<string, unknown[]>,
  failAdd: false,
  failRemove: false,
  addItem: (async () => {}) as (listId: string, instrumentId: string, position: number) => Promise<void>,
  selected: (async () => null) as () => Promise<string | null>,
}));

vi.mock("@/lib/watchlists", async () => {
  const actual = await vi.importActual<typeof import("@/lib/watchlists")>("@/lib/watchlists");
  return {
    ...actual,
    listWatchlists: async () => db.lists.map((l) => ({ ...l })),
    listItems: async (id: string) => [...(db.items[id] ?? [])],
    addItem: (...args: [string, string, number]) => db.addItem(...args),
    removeItem: async (listId: string, instrumentId: string) => {
      if (db.failRemove) throw new Error("offline");
      db.items[listId] = (db.items[listId] ?? []).filter((i) => (i as { id: string }).id !== instrumentId);
    },
    createWatchlist: async (name: string) => {
      const id = `list-${db.lists.length + 1}`;
      db.lists.push({ id, name: actual.validateName(name), position: db.lists.length });
      return id;
    },
    renameWatchlist: async (id: string, name: string) => {
      db.lists.find((l) => l.id === id)!.name = actual.validateName(name);
    },
    deleteWatchlist: async (id: string) => {
      db.lists = db.lists.filter((l) => l.id !== id);
    },
    getSelectedListId: () => db.selected(),
    setSelectedListId: async () => {},
  };
});

beforeEach(() => {
  db.lists = [{ id: "list-1", name: "Principal", position: 0 }];
  db.items = { "list-1": [] };
  db.failAdd = false;
  db.failRemove = false;
  db.selected = async () => null;
  db.addItem = vi.fn(async (listId: string, instrumentId: string) => {
    if (db.failAdd) throw new Error("offline");
    const all = [btc, eth];
    const list = (db.items[listId] ??= []);
    if (!list.some((i) => (i as { id: string }).id === instrumentId)) list.push(all.find((i) => i.id === instrumentId)!);
  });
  mockFetch({
    "/api/instruments": () => ({ body: { instruments: [btc, eth] } }),
    "/api/quotes": (url) => ({ body: { quotes: url.searchParams.get("ids")!.split(",").map((id) => quoteOf(id)) } }),
  });
});
afterEach(() => vi.unstubAllGlobals());

async function addViaSearch(name: string) {
  const user = userEvent.setup();
  await user.type(screen.getByRole("combobox", { name: "Adicionar ativo à lista" }), name.slice(0, 3));
  await user.click(await screen.findByRole("option", { name: new RegExp(name) }));
}

test("shows the empty state when the list has no items", async () => {
  renderWithProviders(<Watchlist />);
  expect(await screen.findByText(/Esta lista está vazia/)).toBeInTheDocument();
});

test("adding an instrument shows it immediately", async () => {
  let release!: () => void;
  db.addItem = vi.fn(() => new Promise<void>((resolve) => { release = resolve; }));
  renderWithProviders(<Watchlist />);
  await screen.findByText(/Esta lista está vazia/);
  await addViaSearch("Bitcoin");
  expect(await screen.findByRole("link", { name: "Bitcoin" })).toBeInTheDocument();
  expect(db.addItem).toHaveBeenCalledWith("list-1", "btc", 0);
  release();
});

test("a failed add is rolled back and shows an error message", async () => {
  db.failAdd = true;
  renderWithProviders(<Watchlist />);
  await screen.findByText(/Esta lista está vazia/);
  await addViaSearch("Bitcoin");
  expect(await screen.findByText("Não foi possível guardar. Tenta de novo.")).toBeInTheDocument();
  await waitFor(() => expect(screen.queryByRole("link", { name: "Bitcoin" })).toBeNull());
});

test("adding an instrument already in the list does not duplicate it", async () => {
  db.items["list-1"] = [btc];
  renderWithProviders(<Watchlist />);
  await screen.findByRole("link", { name: "Bitcoin" });
  await addViaSearch("Bitcoin");
  await waitFor(() => expect(screen.getAllByRole("link", { name: "Bitcoin" })).toHaveLength(1));
  expect(db.addItem).not.toHaveBeenCalled();
});

test("removing an instrument hides it, and a failed removal brings it back", async () => {
  db.items["list-1"] = [btc, eth];
  renderWithProviders(<Watchlist />);
  await userEvent.click(await screen.findByRole("button", { name: "Remover Bitcoin" }));
  await waitFor(() => expect(screen.queryByRole("link", { name: "Bitcoin" })).toBeNull());
  db.failRemove = true;
  await userEvent.click(screen.getByRole("button", { name: "Remover Ethereum" }));
  expect(await screen.findByText("Não foi possível guardar. Tenta de novo.")).toBeInTheDocument();
  expect(await screen.findByRole("link", { name: "Ethereum" })).toBeInTheDocument();
});

test("switching list shows that list's instruments", async () => {
  db.lists.push({ id: "list-2", name: "Cripto", position: 1 });
  db.items["list-2"] = [eth];
  renderWithProviders(<Watchlist />);
  await userEvent.selectOptions(await screen.findByRole("combobox", { name: "Lista" }), "list-2");
  expect(await screen.findByRole("link", { name: "Ethereum" })).toBeInTheDocument();
});

test("delete is disabled when only one watchlist exists", async () => {
  renderWithProviders(<WatchlistManager />);
  expect(await screen.findByRole("button", { name: "Apagar lista Principal" })).toBeDisabled();
  expect(screen.getByText("Não podes apagar a única lista.")).toBeInTheDocument();
});

test("delete is enabled with two lists and removes the list", async () => {
  db.lists.push({ id: "list-2", name: "Cripto", position: 1 });
  renderWithProviders(<WatchlistManager />);
  await userEvent.click(await screen.findByRole("button", { name: "Apagar lista Cripto" }));
  await waitFor(() => expect(screen.queryByDisplayValue("Cripto")).toBeNull());
  expect(screen.getByRole("button", { name: "Apagar lista Principal" })).toBeDisabled();
});

test("rejects an empty name and a name over 40 characters", async () => {
  renderWithProviders(<WatchlistManager />);
  const user = userEvent.setup();
  const input = await screen.findByRole("textbox", { name: "Nova lista" });
  await user.type(input, "   ");
  await user.click(screen.getByRole("button", { name: "Criar" }));
  expect(await screen.findByText("O nome tem de ter entre 1 e 40 caracteres.")).toBeInTheDocument();
  await user.clear(input);
  await user.type(input, "x".repeat(41));
  await user.click(screen.getByRole("button", { name: "Criar" }));
  expect(db.lists).toHaveLength(1);
  await user.clear(input);
  await user.type(input, "x".repeat(40));
  await user.click(screen.getByRole("button", { name: "Criar" }));
  await waitFor(() => expect(db.lists).toHaveLength(2));
});

test("renaming a list saves the trimmed name", async () => {
  renderWithProviders(<WatchlistManager />);
  const user = userEvent.setup();
  const input = await screen.findByDisplayValue("Principal");
  await user.clear(input);
  await user.type(input, "  Ações  ");
  await user.click(screen.getByRole("button", { name: "Guardar Principal" }));
  await waitFor(() => expect(db.lists[0].name).toBe("Ações"));
});

test("the list saved from last time is opened", async () => {
  db.lists.push({ id: "list-2", name: "Cripto", position: 1 });
  db.items["list-2"] = [eth];
  db.selected = async () => "list-2";
  renderWithProviders(<Watchlist />);
  expect(await screen.findByRole("link", { name: "Ethereum" })).toBeInTheDocument();
  expect(screen.getByRole("combobox", { name: "Lista" })).toHaveValue("list-2");
});

test("a list chosen by the user is not undone when the saved choice arrives late", async () => {
  db.lists.push({ id: "list-2", name: "Cripto", position: 1 });
  let arrive!: (id: string | null) => void;
  db.selected = () => new Promise((resolve) => { arrive = resolve; });
  renderWithProviders(<Watchlist />);
  const select = await screen.findByRole("combobox", { name: "Lista" });
  await userEvent.selectOptions(select, "list-2");
  await act(async () => { arrive(null); });
  expect(select).toHaveValue("list-2");
  await addViaSearch("Bitcoin");
  await waitFor(() => expect(db.addItem).toHaveBeenCalledWith("list-2", "btc", 0));
});
