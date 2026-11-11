import { rmSync, writeFileSync } from "node:fs";
import { expect, test } from "@playwright/test";
import { FAIL_FILE } from "../playwright.config";
import { admin, newEmail, signUp } from "./helpers";

const news = (page: import("@playwright/test").Page) =>
  page.locator("section", { has: page.getByRole("heading", { name: "Notícias", exact: true }) });

test.afterEach(async () => {
  rmSync(FAIL_FILE, { force: true });
});

test("the news panel shows headlines with source, time and the breaking badge", async ({ page }) => {
  await signUp(page, newEmail("news"));
  const link = news(page).getByRole("link", { name: /Oil prices jump after OPEC\+ extends output cuts/ });
  await expect(link).toBeVisible();
  await expect(link).toHaveAttribute("target", "_blank");
  const item = news(page).locator("li", { hasText: "Oil prices jump after OPEC+ extends output cuts" });
  await expect(item).toContainText("Fake Wire");
  await expect(item).toContainText("há 8 min");
  await expect(item.getByText("Última hora", { exact: true })).toBeVisible();
  await expect(news(page).locator("li", { hasText: "Nikkei" }).getByText("Última hora", { exact: true })).toHaveCount(0);
});

test("the hottest view groups the same story from two sources", async ({ page }) => {
  await signUp(page, newEmail("hot"));
  await news(page).getByRole("tab", { name: "Mais quentes" }).click();
  const first = news(page).locator("li").first();
  await expect(first).toContainText("OPEC+");
  await expect(first).toContainText("2 fontes");
});

test("filters narrow the list", async ({ page }) => {
  await signUp(page, newEmail("filter"));
  await news(page).getByRole("combobox", { name: "Classe" }).selectOption("crypto");
  await expect(news(page).getByRole("link", { name: /Bitcoin slides/ })).toBeVisible();
  await expect(news(page).getByRole("link", { name: /OPEC/ })).toHaveCount(0);
  await news(page).getByRole("combobox", { name: "Classe" }).selectOption("");
  await news(page).getByRole("combobox", { name: "Região" }).selectOption("asia");
  await expect(news(page).getByRole("link", { name: /Nikkei/ })).toBeVisible();
  await expect(news(page).getByRole("link", { name: /ECB/ })).toHaveCount(0);
});

test("an instrument page lists its related news", async ({ page }) => {
  await signUp(page, newEmail("related"));
  await page.goto("/ativo/btc");
  const related = page.locator("section", { has: page.getByRole("heading", { name: "Notícias relacionadas" }) });
  await expect(related.getByRole("link", { name: /Bitcoin slides/ })).toBeVisible();
  await expect(related.getByRole("link", { name: /OPEC/ })).toHaveCount(0);
});

test("a source that stops answering is named, and stored headlines stay", async ({ page }) => {
  await signUp(page, newEmail("down"));
  await expect(news(page).getByRole("link", { name: /OPEC/ }).first()).toBeVisible();
  // Make every source due again and failing.
  await admin.from("news_sources").update({ fetched_at: "2020-01-01T00:00:00Z" }).neq("source_id", "");
  writeFileSync(FAIL_FILE, "");
  await page.reload();
  await expect(news(page).getByText(/Sem resposta de:/)).toContainText("Fake Wire");
  await expect(news(page).getByRole("link", { name: /OPEC/ }).first()).toBeVisible();
});
