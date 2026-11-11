import { expect, test } from "@playwright/test";
import { addToWatchlist, newEmail, signOut, signUp, watchlist } from "./helpers";

test("create a watchlist, add an instrument, reload, the instrument is still there", async ({ page }) => {
  await signUp(page, newEmail("wl"));

  await page.getByLabel("Conta").click();
  await page.getByRole("link", { name: "Definições" }).click();
  await page.getByRole("textbox", { name: "Nova lista" }).fill("Cripto");
  await page.getByRole("button", { name: "Criar" }).click();
  await expect(page.getByRole("button", { name: "Apagar lista Cripto" })).toBeEnabled();

  await page.goto("/");
  await page.getByRole("combobox", { name: "Lista", exact: true }).selectOption({ label: "Cripto" });
  await addToWatchlist(page, "bitc", "Bitcoin");

  await page.reload();
  await expect(page.getByRole("combobox", { name: "Lista", exact: true })).toHaveValue(/.+/);
  await expect(page.getByRole("combobox", { name: "Lista", exact: true }).locator("option:checked")).toHaveText("Cripto");
  await expect(watchlist(page).getByRole("link", { name: "Bitcoin" })).toBeVisible();
});

test("a second user does not see the first user's watchlist", async ({ page }) => {
  await signUp(page, newEmail("first"));
  await addToWatchlist(page, "ether", "Ethereum");
  await signOut(page);

  await signUp(page, newEmail("second"));
  await expect(watchlist(page).getByText(/Esta lista está vazia/)).toBeVisible();
  await expect(watchlist(page).getByRole("link", { name: "Ethereum" })).toHaveCount(0);
});

test("removing an instrument survives a reload", async ({ page }) => {
  await signUp(page, newEmail("rm"));
  await addToWatchlist(page, "bitc", "Bitcoin");
  await page.getByRole("button", { name: "Remover Bitcoin" }).click();
  await expect(watchlist(page).getByText(/Esta lista está vazia/)).toBeVisible();
  await page.reload();
  await expect(watchlist(page).getByText(/Esta lista está vazia/)).toBeVisible();
});
