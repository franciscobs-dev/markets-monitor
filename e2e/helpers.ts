import { readFileSync } from "node:fs";
import { createClient } from "@supabase/supabase-js";
import { expect, type Page } from "@playwright/test";

const env = Object.fromEntries(
  readFileSync(".env.local", "utf8")
    .split("\n")
    .filter((line) => line.includes("="))
    .map((line) => [line.slice(0, line.indexOf("=")), line.slice(line.indexOf("=") + 1)]),
);

/** Service-role client, for arranging database state the UI cannot reach. */
export const admin = createClient(env.NEXT_PUBLIC_SUPABASE_URL, env.SUPABASE_SERVICE_ROLE_KEY, {
  auth: { persistSession: false, autoRefreshToken: false },
});

export const PASSWORD = "e2e-password-123";
export const newEmail = (label: string) => `${label}-${Date.now()}-${Math.floor(Math.random() * 1e6)}@example.test`;

export async function signUp(page: Page, email: string) {
  await page.goto("/registo", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Palavra-passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Criar conta" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("heading", { name: "Mercados" })).toBeVisible();
}

export async function signIn(page: Page, email: string) {
  await page.goto("/login", { waitUntil: "networkidle" });
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Palavra-passe").fill(PASSWORD);
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page).toHaveURL("/");
}

export async function signOut(page: Page) {
  await page.getByLabel("Conta").click();
  await page.getByRole("button", { name: "Sair" }).click();
  await expect(page).toHaveURL("/login");
}

export async function addToWatchlist(page: Page, query: string, name: string) {
  await page.getByRole("combobox", { name: "Adicionar ativo à lista" }).fill(query);
  await page.getByRole("option", { name: new RegExp(name) }).click();
  await expect(watchlist(page).getByRole("link", { name })).toBeVisible();
}

export const watchlist = (page: Page) => page.locator("section", { has: page.getByRole("heading", { name: "Watchlist" }) });
export const markets = (page: Page) => page.locator("section", { has: page.getByRole("heading", { name: "Mercados" }) });
