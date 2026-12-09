import { getEnv } from "./env";
import { createLink, ownerExists } from "./links";

/**
 * First start: while no owner account exists, prints a single-use link to create it. Without
 * this link nobody can claim the owner's address, even knowing it. Older links stay valid, so a
 * restart (every file save in development) does not break the page being filled in; they all
 * stop working once the owner exists (`currentStatus` in links.ts).
 */
export async function announceOwnerSetup(): Promise<string | null> {
  if (await ownerExists()) return null;
  const { url } = await createLink("setup", { role: "superadmin" });
  console.info(
    `\nAucun compte propriétaire. Ouvre ce lien pour le créer (${getEnv().SUPER_ADMIN_EMAIL}, valable 24 h) :\n${url}\n`,
  );
  return url;
}
