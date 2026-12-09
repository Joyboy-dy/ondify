/**
 * Development accounts (one admin, one listener) for working on screens. The owner account is
 * not seeded: it comes from the first-account link the API prints, like in production.
 * Run: bun run --filter @ondify/api seed
 */
import { auth } from "./auth";
import { prisma } from "./db";
import { getEnv } from "./env";

export const DEV_ACCOUNTS = [
  {
    name: "Admin de test",
    email: "admin@ondify.test",
    password: "admin-ondify-dev",
    role: "admin",
  },
  {
    name: "Auditeur de test",
    email: "auditeur@ondify.test",
    password: "auditeur-ondify-dev",
    role: "listener",
  },
] as const;

/** The seed never runs against production. */
export function assertNotProduction(nodeEnv: string): void {
  if (nodeEnv === "production")
    throw new Error("Le seed de développement est interdit en production.");
}

if (import.meta.main) {
  assertNotProduction(getEnv().NODE_ENV);
  for (const account of DEV_ACCOUNTS) {
    if (await prisma.user.findUnique({ where: { email: account.email } })) continue;
    await auth.api.createUser({ body: { ...account } });
    console.info(`Compte créé : ${account.email} / ${account.password}`);
  }
  process.exit(0);
}
