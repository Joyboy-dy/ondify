/** Environment of the end-to-end run: its own database and ports, never the development ones. */
export const E2E_WEB_PORT = 3290;
export const E2E_API_PORT = 3292;
export const E2E_URL = `http://localhost:${E2E_WEB_PORT}`;
export const OWNER_EMAIL = "owner@ondify.test";

export const e2eEnv: Record<string, string> = {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://ondify:ondify@localhost:5452/ondify_e2e",
  APP_URL: E2E_URL,
  API_PORT: String(E2E_API_PORT),
  API_INTERNAL_URL: `http://localhost:${E2E_API_PORT}`,
  PORT: String(E2E_WEB_PORT),
  BETTER_AUTH_SECRET: "e2e-secret-e2e-secret-e2e-secret-0000",
  BETTER_AUTH_URL: E2E_URL,
  SUPER_ADMIN_EMAIL: OWNER_EMAIL,
  S3_ENDPOINT: "http://localhost:9019",
  S3_REGION: "auto",
  S3_BUCKET: "ondify-e2e",
  S3_ACCESS_KEY_ID: "ondify-dev",
  S3_SECRET_ACCESS_KEY: "ondify-local-dev",
};
