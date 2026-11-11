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

  await userEvent.click(screen.getByRole("button", { name: "DW" }));
  expect(screen.getByRole("button", { name: "DW" })).toHaveAttribute("aria-pressed", "true");
  expect(frame().src).toContain("channel=UCknLrEdhRCp1aegoMqRaCZg");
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
