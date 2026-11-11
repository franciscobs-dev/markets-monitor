import { rmSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAIL_FILE } from "../playwright.config";
import { admin, markets, newEmail, signUp } from "./helpers";

// These tests break the data source on purpose; they run last and restore it.
test.afterEach(async () => {
  rmSync(FAIL_FILE, { force: true });
  await admin.from("quote_cache").delete().neq("instrument_id", "");
  await admin.from("provider_usage").delete().neq("provider", "");
});

test("with the provider failing and a warm cache, quotes show the stale warning", async ({ page }) => {
  await signUp(page, newEmail("stale"));
  await markets(page).getByRole("tab", { name: "Cripto" }).click();
  const row = markets(page).getByRole("row", { name: /Bitcoin/ });
  await expect(row).not.toContainText("indisponível");
  await expect(row.getByText("Dado desatualizado")).toHaveCount(0);

  // Age the cache past every TTL, then break the provider.
  await admin.from("quote_cache").update({ fetched_at: "2020-01-01T00:00:00Z" }).neq("instrument_id", "");
  writeFileSync(FAIL_FILE, "");
  await page.reload();
  await markets(page).getByRole("tab", { name: "Cripto" }).click();

  await expect(row.getByText("Dado desatualizado")).toBeAttached();
  await expect(row).not.toContainText("indisponível");
});

test("with the provider failing and no cache, cells show 'indisponível' and the page still works", async ({ page }) => {
  await admin.from("quote_cache").delete().neq("instrument_id", "");
  writeFileSync(FAIL_FILE, "");
  await signUp(page, newEmail("nocache"));

  await expect(markets(page).getByRole("row", { name: /S&P 500/ })).toContainText("indisponível");
  await markets(page).getByRole("tab", { name: "Forex" }).click();
  await expect(markets(page).getByRole("row", { name: /EUR\/USD/ })).toContainText("indisponível");
  await expect(page.getByRole("heading", { name: "Watchlist" })).toBeVisible();
  await expect(page.getByRole("heading", { name: "Notícias", exact: true })).toBeVisible();
});
