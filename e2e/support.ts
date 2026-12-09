/**
 * Test chores for the end-to-end run, run with Bun (the Playwright runner is Node):
 *   bun e2e/support.ts prepare                  create the database if needed, apply migrations
 *   bun e2e/support.ts reset                    empty every table and the test bucket
 *   bun e2e/support.ts link <kind> [expired]    print a fresh link (setup, invitation, reset)
 *   bun e2e/support.ts owner <email> <password> create the owner's account directly
 *   bun e2e/support.ts quota <bytes>            set the app's quota
 *   bun e2e/support.ts wav <seconds>            write a short WAV tone and print its path
 */
import { S3Client, SQL } from "bun";
import { tmpdir } from "node:os";
import { join } from "node:path";

const url = process.env.DATABASE_URL ?? "";
const database = new URL(url).pathname.slice(1);
const bucket = process.env.S3_BUCKET ?? "";
// Emptying tables and buckets is only ever allowed on the dedicated test ones.
if (!database.endsWith("_e2e") || !bucket.endsWith("-e2e")) {
  throw new Error(`Refusing to touch database "${database}" or bucket "${bucket}".`);
}

const [command, ...args] = process.argv.slice(2);

if (command === "prepare") {
  const server = new SQL(url.replace(/\/[^/?]+(\?|$)/, "/postgres$1"));
  const [found] = await server`select 1 from pg_database where datname = ${database}`;
  if (!found) await server.unsafe(`create database "${database}"`);
  await server.close();
  const migrate = Bun.spawnSync(["bun", "x", "prisma", "migrate", "deploy"], {
    cwd: join(import.meta.dir, "../packages/db"),
    stdout: "inherit",
    stderr: "inherit",
  });
  process.exit(migrate.exitCode);
} else if (command === "reset") {
  const sql = new SQL(url);
  const tables: { tablename: string }[] =
    await sql`select tablename from pg_tables where schemaname = 'public' and tablename <> '_prisma_migrations'`;
  if (tables.length) {
    await sql.unsafe(
      `truncate ${tables.map((t) => `"${t.tablename}"`).join(", ")} restart identity cascade`,
    );
  }
  // Back to a freshly migrated database: the IA category comes from a migration, not from use.
  await sql`insert into "category" ("id", "name", "nameKey", "key") values ('category-ai', 'IA', 'ia', 'ai')`;
  await sql.close();
  const s3 = new S3Client({
    endpoint: process.env.S3_ENDPOINT,
    region: process.env.S3_REGION,
    bucket,
    accessKeyId: process.env.S3_ACCESS_KEY_ID,
    secretAccessKey: process.env.S3_SECRET_ACCESS_KEY,
  });
  const listed = await s3.list().catch(() => null);
  await Promise.all((listed?.contents ?? []).map((object) => s3.delete(object.key)));
} else if (command === "link") {
  const { createLink } = await import("../apps/api/src/links");
  const { prisma } = await import("../apps/api/src/db");
  const kind = args[0] as Parameters<typeof createLink>[0];
  const link = await createLink(kind, kind === "invitation" ? { role: "listener" } : {});
  if (args[1] === "expired") {
    await prisma.accessLink.update({
      where: { id: link.id },
      data: { expiresAt: new Date(Date.now() - 1000) },
    });
  }
  console.info(link.url);
  await prisma.$disconnect();
} else if (command === "owner") {
  const { auth } = await import("../apps/api/src/auth");
  const [email = "", password = ""] = args;
  await auth.api.createUser({
    body: { name: "Propriétaire", email, password, role: "superadmin" },
  });
  process.exit(0);
} else if (command === "quota") {
  const { prisma } = await import("../apps/api/src/db");
  const quotaBytes = BigInt(args[0] ?? "0");
  await prisma.appSettings.upsert({
    where: { id: 1 },
    create: { id: 1, quotaBytes },
    update: { quotaBytes },
  });
  await prisma.$disconnect();
} else if (command === "wav") {
  const path = join(tmpdir(), `ondify-e2e-${Date.now()}.wav`);
  const seconds = args[0] ?? "3";
  const ffmpeg = Bun.spawnSync([
    "ffmpeg",
    "-v",
    "error",
    "-f",
    "lavfi",
    "-i",
    `sine=frequency=440:duration=${seconds}`,
    path,
  ]);
  if (ffmpeg.exitCode !== 0) throw new Error(ffmpeg.stderr.toString());
  console.info(path);
} else {
  throw new Error(`Unknown command "${command}".`);
}
