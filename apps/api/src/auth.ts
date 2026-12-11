import { betterAuth } from "better-auth/minimal";
import { prismaAdapter } from "better-auth/adapters/prisma";
import { admin } from "better-auth/plugins/admin";
import { bearer } from "better-auth/plugins/bearer";
import { createAccessControl } from "better-auth/plugins/access";
import { adminAc, defaultStatements, userAc } from "better-auth/plugins/admin/access";
import { PASSWORD_MAX, PASSWORD_MIN } from "@ondify/shared";
import { prisma } from "./db";
import { getEnv } from "./env";

const env = getEnv();

const ac = createAccessControl(defaultStatements);
/** Better Auth permissions per role: only the owner may use its admin endpoints. */
const roles = {
  superadmin: ac.newRole({ ...adminAc.statements }),
  admin: ac.newRole({ ...userAc.statements }),
  listener: ac.newRole({ ...userAc.statements }),
};

export const auth = betterAuth({
  basePath: "/api/auth",
  baseURL: env.BETTER_AUTH_URL,
  secret: env.BETTER_AUTH_SECRET,
  trustedOrigins: [env.APP_URL],
  database: prismaAdapter(prisma, { provider: "postgresql" }),
  // No public sign-up: accounts come only from invitation and first-account links (links.ts).
  emailAndPassword: {
    enabled: true,
    disableSignUp: true,
    minPasswordLength: PASSWORD_MIN,
    maxPasswordLength: PASSWORD_MAX,
  },
  rateLimit: { enabled: env.NODE_ENV !== "test" },
  // Only the owner reaches Better Auth's own admin endpoints (roles, bans); admins use our
  // routes, which apply the role matrix of docs/product/actors.md.
  plugins: [
    // The phone app keeps its session as a token, sent as `Authorization: Bearer`.
    bearer(),
    admin({
      ac,
      roles,
      adminRoles: ["superadmin"],
      defaultRole: "listener",
    }),
  ],
});
