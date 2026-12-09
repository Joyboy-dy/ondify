/**
 * Test database chores for the end-to-end run, run with Bun (the Playwright runner is Node):
 *   bun e2e/support.ts prepare               create the database if needed, apply migrations
 *   bun e2e/support.ts reset                 empty every table
 *   bun e2e/support.ts link <kind> [expired] print a fresh link (setup, invitation, reset)
 */
import { SQL } from "bun";
import { join } from "node:path";

const url = process.env.DATABASE_URL ?? "";
const database = new URL(url).pathname.slice(1);
// Emptying tables is only ever allowed on the dedicated test database.
if (!database.endsWith("_e2e")) throw new Error(`Refusing to touch database "${database}".`);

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
  await sql.close();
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
} else {
  throw new Error(`Unknown command "${command}".`);
}
