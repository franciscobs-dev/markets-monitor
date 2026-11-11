import { screen } from "@testing-library/react";
import userEvent from "@testing-library/user-event";
import { resetStoredJson } from "@/hooks/useStoredJson";
import { renderWithProviders } from "@/test-utils";
import { LivePanel } from "./LivePanel";

beforeEach(() => {
  localStorage.clear();
  resetStoredJson();
});

test("plays the first TV channel's live slot, muted, and switches channel", async () => {
  renderWithProviders(<LivePanel />);
  const frame = () => screen.getByTitle(/Ao vivo:/) as HTMLIFrameElement;
  expect(frame().src).toContain("/embed/live_stream?channel=UCIALMKvObZNtJ6AmdCLP7Lg");
  expect(frame().src).toContain("mute=1");

  await userEvent.click(screen.getByRole("button", { name: "Internacional" }));
  await userEvent.click(screen.getByRole("button", { name: "DW News" }));
  expect(screen.getByRole("button", { name: "DW News" })).toHaveAttribute("aria-pressed", "true");
  expect(frame().src).toContain("channel=UCknLrEdhRCp1aegoMqRaCZg");
});

test("shows four channels side by side and swaps the oldest for a new one", async () => {
  renderWithProviders(<LivePanel />);
  await userEvent.click(screen.getByRole("button", { name: "4 ecrãs" }));
  expect(screen.getAllByTitle(/Ao vivo:/)).toHaveLength(4);
  await userEvent.click(screen.getByRole("button", { name: "Yahoo Finance" }));
  const titles = screen.getAllByTitle(/Ao vivo:/).map((f) => f.getAttribute("title"));
  expect(titles).toHaveLength(4);
  expect(titles).toContain("Ao vivo: Yahoo Finance");
  expect(titles).not.toContain("Ao vivo: Bloomberg");
});

test("webcams filter by region and remember the choice", async () => {
  const { unmount } = renderWithProviders(<LivePanel />);
  await userEvent.click(screen.getByRole("tab", { name: "Webcams" }));
  await userEvent.click(screen.getByRole("button", { name: "Ásia" }));
  expect(screen.queryByRole("button", { name: /Times Square/ })).not.toBeInTheDocument();
  await userEvent.click(screen.getByRole("button", { name: /Shibuya/ }));
  expect((screen.getByTitle(/Ao vivo:/) as HTMLIFrameElement).src).toContain("/embed/5B4LmH4JbnY");
  unmount();

  renderWithProviders(<LivePanel />);
  expect(await screen.findByRole("tab", { name: "Webcams" })).toHaveAttribute("aria-selected", "true");
  expect((screen.getByTitle(/Ao vivo:/) as HTMLIFrameElement).src).toContain("/embed/5B4LmH4JbnY");
});

test("links to the same video on YouTube in a new tab", () => {
  renderWithProviders(<LivePanel />);
  const link = screen.getByRole("link", { name: /Abrir no YouTube/ });
  expect(link).toHaveAttribute("href", "https://www.youtube.com/channel/UCIALMKvObZNtJ6AmdCLP7Lg/live");
  expect(link).toHaveAttribute("rel", "noopener noreferrer");
});
