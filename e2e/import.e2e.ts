import { expect, test, type Page } from "@playwright/test";
import { OWNER_EMAIL } from "./env";
import { open, signIn, support } from "./helpers";

const OWNER_PASSWORD = "owner-e2e-password";

async function chooseFile(page: Page, path: string) {
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choisir des fichiers" }).click();
  await (await chooser).setFiles(path);
}

test.describe.configure({ mode: "serial" });
test.beforeAll(() => {
  support("reset");
  support("owner", OWNER_EMAIL, OWNER_PASSWORD);
});

test("importer un morceau IA : conversion, catégorie IA et doublon", async ({ page }) => {
  const wav = support("wav", "3");
  await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
  await expect(page).toHaveURL("/");
  await open(page, "/admin/importer");
  await expect(page.getByRole("heading", { name: "Importer" })).toBeVisible();

  await chooseFile(page, wav);
  const row = page.getByRole("listitem").filter({ hasText: /ondify-e2e-\d+\.wav/ });
  await expect(row.getByText("Converti")).toBeVisible({ timeout: 30_000 });
  await expect(row.getByText(/WAV .* → AAC /)).toBeVisible();

  await row.getByRole("checkbox", { name: "IA" }).click();
  await expect(row.getByRole("checkbox", { name: "IA" })).toBeChecked();
  await open(page, "/admin/importer");
  await expect(
    page
      .getByRole("listitem")
      .filter({ hasText: /ondify-e2e-\d+\.wav/ })
      .getByRole("checkbox", { name: "IA" }),
  ).toBeChecked();

  await chooseFile(page, wav);
  await expect(page.getByText(/Déjà dans la bibliothèque : /)).toBeVisible();
  await page.getByRole("button", { name: "Ignorer" }).click();
  await expect(page.getByText(/Déjà dans la bibliothèque : /)).toHaveCount(0);

  // The sheet keeps the IA choice, and saving it shows the track to listeners.
  await page.getByRole("link", { name: /^Décrire ondify-e2e-\d+\.wav$/ }).click();
  await expect(page.getByRole("switch", { name: "Généré par IA" })).toBeChecked();
  await page.getByRole("combobox", { name: "Licence" }).click();
  await page.getByRole("option", { name: "Création personnelle" }).click();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page).toHaveURL("/admin/bibliotheque");
  const track = page.getByRole("listitem").filter({ hasText: /ondify e2e \d+/ });
  await expect(track.getByText("IA", { exact: true })).toBeVisible();
  await expect(track.getByText("Visible")).toBeVisible();
});

test("import refusé, quota plein", async ({ page }) => {
  support("quota", "1024");
  const wav = support("wav", "2");
  await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
  await expect(page).toHaveURL("/");
  await open(page, "/admin/importer");

  await chooseFile(page, wav);
  await expect(page.getByText(/Refusé : il reste 0 o sur les 1 Ko/)).toBeVisible();
  await page.getByRole("link", { name: "Agrandir le quota" }).click();
  await expect(page.getByRole("heading", { name: "Stockage" })).toBeVisible();

  await page.getByRole("textbox", { name: "Quota" }).fill("2");
  await page.getByRole("textbox", { name: "Quota" }).blur();
  await page.getByRole("button", { name: "Passer à 2 Go" }).click();
  await expect(page.getByText("utilisés sur 2 Go")).toBeVisible();
});
