import { expect, test } from "@playwright/test";
import { OWNER_EMAIL } from "./env";
import { open, openAccount, signIn, support } from "./helpers";

const OWNER_PASSWORD = "owner-e2e-password";
const LISTENER = { name: "Camille", email: "camille@ondify.test", password: "camille-e2e-pass" };

test.describe.configure({ mode: "serial" });
test.beforeAll(() => {
  support("reset");
});

test("premier compte du super admin", async ({ page, browser }) => {
  const url = support("link", "setup");
  await open(page, url);
  await expect(page.getByRole("heading", { name: "Ouvre ton Ondify" })).toBeVisible();
  await expect(page.getByLabel("E-mail")).toHaveValue(OWNER_EMAIL);
  await page.getByLabel("Ton nom").fill("Propriétaire");
  await page.getByLabel("Mot de passe", { exact: true }).fill(OWNER_PASSWORD);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Espace admin" })).toBeVisible();
  await openAccount(page);
  // The name and the role read the same here: "Propriétaire".
  await expect(page.getByText("Propriétaire", { exact: true })).toHaveCount(2);

  const other = await browser.newPage();
  await other.goto(url);
  await expect(other.getByRole("heading", { name: "Ce lien a déjà servi" })).toBeVisible();
  await other.close();
});

test("connexion et déconnexion", async ({ page }) => {
  await page.goto("/");
  await expect(page).toHaveURL(/\/connexion\?redirect=/);

  await signIn(page, OWNER_EMAIL, "wrong-password");
  await expect(page.getByRole("alert")).toHaveText(
    "L'e-mail ou le mot de passe ne correspond pas.",
  );

  await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
  await expect(page).toHaveURL("/");
  await openAccount(page);
  await page.getByRole("menuitem", { name: "Se déconnecter" }).click();
  await expect(page).toHaveURL(/\/connexion/);
});

test("invitation puis rejoindre, et un auditeur refusé sur /admin", async ({ page, browser }) => {
  await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
  await expect(page).toHaveURL("/");
  await open(page, "/admin/invitations");
  await page.getByRole("button", { name: "Créer le lien" }).click();
  const shown = await page.getByText(/\/i\/[\w-]+$/).textContent();
  const link = `http://${shown?.trim()}`;
  await page.context().clearCookies();

  await open(page, link);
  await expect(page.getByRole("heading", { name: "Bienvenue sur Ondify" })).toBeVisible();
  await page.getByLabel("Ton nom").fill(LISTENER.name);
  await page.getByLabel("E-mail").fill(LISTENER.email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(LISTENER.password);
  await page.getByRole("button", { name: "Créer mon compte" }).click();
  await expect(page).toHaveURL("/");
  await expect(page.getByRole("link", { name: "Espace admin" })).toHaveCount(0);
  await openAccount(page);
  await expect(page.getByText("Auditeur", { exact: true })).toBeVisible();
  await expect(page.getByRole("menuitem", { name: "Espace admin" })).toHaveCount(0);
  await page.keyboard.press("Escape");

  await page.goto("/admin/invitations");
  await expect(page).toHaveURL("/");
  expect((await page.request.get("/api/admin/invitations")).status()).toBe(403);

  const other = await browser.newPage();
  await other.goto(link);
  await expect(other.getByRole("heading", { name: "Ce lien a déjà servi" })).toBeVisible();
  await other.close();
});

test("lien d'invitation expiré", async ({ page }) => {
  await page.goto(support("link", "invitation", "expired"));
  await expect(page.getByRole("heading", { name: "Ce lien a expiré" })).toBeVisible();
});
