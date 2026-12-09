import { expect, test } from "@playwright/test";
import { OWNER_EMAIL } from "./env";
import { open, signIn, support } from "./helpers";

const OWNER_PASSWORD = "owner-e2e-password";

test.beforeAll(() => {
  support("reset");
  support("owner", OWNER_EMAIL, OWNER_PASSWORD);
});

test("écouter avec les paroles en direct", async ({ page }) => {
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
  const trackId = new URL(page.url()).pathname.split("/").at(-1) ?? "";
  await page.getByRole("combobox", { name: "Licence" }).click();
  await page.getByRole("option", { name: "Création personnelle" }).click();
  await page.getByRole("button", { name: "Publier" }).click();
  await expect(page).toHaveURL("/admin/bibliotheque");

  // Plain lyrics, placed by ear: a key at the start of each line while the track plays.
  await open(page, `/admin/bibliotheque/${trackId}/paroles`);
  await page
    .getByLabel("Texte des paroles")
    .fill("[Couplet]\nPremière ligne\nDeuxième ligne\n\nTroisième ligne");
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Paroles enregistrées.")).toBeVisible();
  await expect(page.getByText(/3 lignes, pas encore calées/)).toBeVisible();

  await page.getByRole("button", { name: "Caler en écoutant" }).click();
  const next = page.getByRole("button", { name: "Ligne suivante" });
  await expect(next).toBeFocused();
  for (let line = 0; line < 3; line++) {
    await page.waitForTimeout(1500);
    await page.keyboard.press("Space");
  }
  await expect(next).toHaveCount(0);
  await expect(page.getByText(/3 lignes, toutes calées/)).toBeVisible();
  await page.getByRole("button", { name: "Enregistrer" }).click();
  await expect(page.getByText("Paroles enregistrées.")).toBeVisible();

  // The player shows them live, and a touch on a line goes back there.
  await open(page, "/");
  await page
    .getByRole("button", { name: /ondify e2e \d+/ })
    .first()
    .click();
  const player = page.getByRole("region", { name: "Lecteur" });
  await player.getByRole("button", { name: "Paroles" }).click();
  const lyrics = page.getByRole("dialog").getByRole("region", { name: "Paroles" });
  // The lines were placed about 1.5 s apart: the third one is not sung yet when it starts.
  await expect(lyrics.getByRole("button", { name: "Troisième ligne" })).not.toHaveAttribute(
    "aria-current",
    "true",
  );
  await expect(lyrics.getByRole("button", { name: "Troisième ligne" })).toHaveAttribute(
    "aria-current",
    "true",
    { timeout: 15_000 },
  );
  await lyrics.getByRole("button", { name: "Première ligne" }).click();
  await expect(lyrics.getByRole("button", { name: "Première ligne" })).toHaveAttribute(
    "aria-current",
    "true",
  );
});
