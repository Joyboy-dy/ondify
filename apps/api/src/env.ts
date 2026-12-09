import { z } from "zod";

/** The API's environment, validated when the server starts. */
const envSchema = z.object({
  NODE_ENV: z.enum(["development", "test", "production"]).default("development"),
  API_PORT: z.coerce.number().int().positive().default(3191),
  DATABASE_URL: z.url(),
  APP_URL: z.url(),
  BETTER_AUTH_SECRET: z.string().min(32),
  BETTER_AUTH_URL: z.url(),
  SUPER_ADMIN_EMAIL: z.email().trim().toLowerCase(),
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default("auto"),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  /** Reclip, the owner's downloader: pasting a link imports the track. Empty: no link field. */
  RECLIP_URL: z.union([z.url({ protocol: /^https?$/ }), z.literal("")]).default(""),
  RECLIP_API_KEY: z.string().trim().default(""),
});

export type Env = z.infer<typeof envSchema>;

let cached: Env | undefined;

/** Reads and validates the environment once; prints every problem and exits if it is invalid. */
export function getEnv(): Env {
  if (cached) return cached;
  const parsed = envSchema.safeParse(process.env);
  if (!parsed.success) {
    console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
    process.exit(1);
  }
  cached = parsed.data;
  return cached;
}
