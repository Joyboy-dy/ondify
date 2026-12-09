/** Placeholder environment for unit tests: nothing here connects to a database. */
Object.assign(process.env, {
  NODE_ENV: "test",
  DATABASE_URL: "postgresql://test:test@localhost:5432/test",
  APP_URL: "http://localhost:3190",
  BETTER_AUTH_SECRET: "test-secret-test-secret-test-secret-00",
  BETTER_AUTH_URL: "http://localhost:3190",
  SUPER_ADMIN_EMAIL: "proprietaire@exemple.fr",
  S3_ENDPOINT: "http://localhost:9019",
  S3_BUCKET: "test",
  S3_ACCESS_KEY_ID: "test",
  S3_SECRET_ACCESS_KEY: "test",
});
