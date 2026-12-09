import { execFileSync } from "node:child_process";
import type { Page } from "@playwright/test";
import { e2eEnv } from "./env";

/** Runs a chore of e2e/support.ts and returns what it printed. */
export const support = (...args: string[]) =>
  execFileSync("bun", ["e2e/support.ts", ...args], {
    env: { ...process.env, ...e2eEnv },
    encoding: "utf8",
  }).trim();

/** Server-rendered pages answer clicks only once the app is loaded. */
export async function open(page: Page, url: string) {
  await page.goto(url, { waitUntil: "networkidle" });
}

export async function signIn(page: Page, email: string, password: string) {
  await open(page, "/connexion");
  await page.getByLabel("E-mail").fill(email);
  await page.getByLabel("Mot de passe", { exact: true }).fill(password);
  await page.getByRole("button", { name: "Se connecter" }).click();
}

/** The account menu holds the name, the role and "Se déconnecter". */
export async function openAccount(page: Page) {
  await page.getByRole("button", { name: "Mon compte" }).click();
}
