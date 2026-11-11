import { expect, test } from "@playwright/test";
import { newEmail, signIn, signOut, signUp } from "./helpers";

test("sign up, land on the dashboard, sign out, sign in again", async ({ page }) => {
  const email = newEmail("auth");
  await signUp(page, email);
  await signOut(page);
  await signIn(page, email);
  await expect(page.getByRole("heading", { name: "Watchlist" })).toBeVisible();
});

test("visiting / without a session redirects to /login", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL("/login");
  await page.goto("/ativo/btc");
  await expect(page).toHaveURL("/login");
});

test("the API refuses requests without a session", async ({ request }) => {
  const response = await request.get("/api/quotes?ids=btc");
  expect(response.status()).toBe(401);
});

test("a wrong password shows an error and stays on the login page", async ({ page }) => {
  const email = newEmail("wrong");
  await signUp(page, email);
  await signOut(page);
  await page.getByLabel("Email").fill(email);
  await page.getByLabel("Palavra-passe").fill("not-the-password");
  await page.getByRole("button", { name: "Entrar", exact: true }).click();
  await expect(page.getByText("Email ou palavra-passe incorretos.")).toBeVisible();
  await expect(page).toHaveURL("/login");
});
