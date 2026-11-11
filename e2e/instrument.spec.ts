import { expect, test } from "@playwright/test";
import { markets, newEmail, signUp } from "./helpers";

test("open an instrument page from the table and see the chart", async ({ page }) => {
  await signUp(page, newEmail("inst"));
  await markets(page).getByRole("tab", { name: "Cripto" }).click();
  await expect(page).toHaveURL(/tab=crypto/);
  await markets(page).getByRole("link", { name: "Bitcoin" }).click();

  await expect(page).toHaveURL("/ativo/btc");
  await expect(page.getByRole("heading", { name: "Bitcoin" })).toBeVisible();
  await expect(page.getByRole("radio", { name: "1A" })).toBeChecked();
  await expect(page.locator("main canvas").first()).toBeVisible();
  await expect(page.getByText("histórico indisponível")).toHaveCount(0);
});

test("an unknown instrument gives the not-found page", async ({ page }) => {
  await signUp(page, newEmail("nf"));
  const response = await page.goto("/ativo/does-not-exist");
  expect(response?.status()).toBe(404);
  await expect(page.getByRole("heading", { name: "Página não encontrada" })).toBeVisible();
});

test("the header search opens an instrument", async ({ page }) => {
  await signUp(page, newEmail("search"));
  await page.getByRole("combobox", { name: "Pesquisar ativos" }).fill("gold");
  await expect(page.getByRole("option", { name: /Gold/ })).toBeVisible();
  await page.keyboard.press("ArrowDown");
  await page.keyboard.press("Enter");
  await expect(page).toHaveURL("/ativo/gold");
});

test("language and theme changes apply at once and survive a reload", async ({ page }) => {
  await signUp(page, newEmail("prefs"));
  await page.goto("/definicoes");
  await page.getByText("English").click();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await page.getByText("Light").click();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await page.reload();
  await expect(page.getByRole("heading", { name: "Settings" })).toBeVisible();
  await expect(page.locator("html")).not.toHaveClass(/dark/);
  await expect(page.locator("html")).toHaveAttribute("lang", "en");
});
