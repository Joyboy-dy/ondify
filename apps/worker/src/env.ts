import { z } from "zod";

/** The worker's environment, validated when it starts. */
const envSchema = z.object({
  DATABASE_URL: z.url(),
  S3_ENDPOINT: z.url(),
  S3_REGION: z.string().min(1).default("auto"),
  S3_BUCKET: z.string().min(3),
  S3_ACCESS_KEY_ID: z.string().min(1),
  S3_SECRET_ACCESS_KEY: z.string().min(1),
  /** The align service, which places lyrics on the music. Empty: lines are placed by ear only. */
  ALIGN_URL: z.union([z.url(), z.literal("")]).optional(),
  /** Reclip, the owner's downloader: pasting a link imports the track. Empty: no link field. */
  RECLIP_URL: z.union([z.url({ protocol: /^https?$/ }), z.literal("")]).default(""),
  RECLIP_API_KEY: z.string().trim().default(""),
});

const parsed = envSchema.safeParse(process.env);
if (!parsed.success) {
  console.error(`Invalid environment configuration:\n${z.prettifyError(parsed.error)}`);
  process.exit(1);
}

export const env = parsed.data;
