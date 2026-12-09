import { expect, test } from "@playwright/test";
import { OWNER_EMAIL } from "./env";
import { open, signIn, support } from "./helpers";

const OWNER_PASSWORD = "owner-e2e-password";

test.beforeAll(() => {
  support("reset");
  support("owner", OWNER_EMAIL, OWNER_PASSWORD);
});

test("écouter hors ligne", async ({ page, context }) => {
  test.setTimeout(90_000);
  const wav = support("wav", "10");
  await signIn(page, OWNER_EMAIL, OWNER_PASSWORD);
  await expect(page).toHaveURL("/");

  // A track, converted and published.
  await open(page, "/admin/importer");
  const chooser = page.waitForEvent("filechooser");
  await page.getByRole("button", { name: "Choisir des fichiers" }).click();
  await (await chooser).setFiles(wav);
  const row = page.getByRole("listitem").filter({ hasText: /ondify-e2e-\d+\.wav/ });
  await expect(row.getByText("Converti")).toBeVisible({ timeout: 30_000 });
  await page.getByRole("link", { name: /^Décrire ondify-e2e-\d+\.wav$/ }).click();
  await page.getByRole("combobox", { name: "Licence" }).click();
  await page.getByRole("option", { name: "Création personnelle" }).click();
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL("/admin/bibliotheque");

  // Downloaded from the player, once the service worker looks after the page.
  await open(page, "/");
  await expect
    .poll(() => page.evaluate(() => navigator.serviceWorker.controller !== null))
    .toBe(true);
  await page
    .getByRole("button", { name: /ondify e2e \d+/ })
    .first()
    .click();
  const player = page.getByRole("region", { name: "Lecteur" });
  await player.getByRole("button", { name: "Pause" }).click();
  // The slim bar keeps the essentials: one track is downloaded from the full-screen player.
  await player.getByRole("button", { name: /^Ouvrir le lecteur/ }).click();
  const sheet = page.getByRole("dialog");
  await sheet.getByRole("button", { name: "Télécharger ce morceau" }).click();
  await expect(sheet.getByRole("button", { name: "Retirer ce morceau de l'appareil" })).toBeVisible(
    { timeout: 15_000 },
  );
  await page.keyboard.press("Escape");
  await expect
    .poll(() => page.evaluate(async () => (await caches.match("/hors-ligne")) !== undefined))
    .toBe(true);

  // No network: any page leads to Hors ligne, and the track plays from the device.
  await context.setOffline(true);
  await page.goto("/");
  await expect(page).toHaveURL("/hors-ligne");
  await expect(page.getByRole("heading", { name: "Hors ligne" })).toBeVisible();
  await expect(
    page.getByText("Pas de réseau. Tout ce qui est ici se lit quand même."),
  ).toBeVisible();
  await page
    .getByRole("button", { name: /ondify e2e \d+/ })
    .first()
    .click();
  const seek = page.getByRole("region", { name: "Lecteur" }).getByRole("slider", {
    name: "Position dans le morceau",
  });
  // The seek bar is a range input: its value is the position in seconds.
  await expect
    .poll(async () => Number(await seek.inputValue()), { timeout: 15_000 })
    .toBeGreaterThan(1);
  await context.setOffline(false);
});
