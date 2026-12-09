// Starts the API and the worker of the end-to-end run, on its own database: one command for
// Playwright, which waits on the API's health route.
import { join } from "node:path";

const root = join(import.meta.dir, "..");
const prepare = Bun.spawnSync(["bun", "e2e/support.ts", "prepare"], {
  cwd: root,
  stdout: "inherit",
  stderr: "inherit",
});
if (prepare.exitCode !== 0) process.exit(prepare.exitCode ?? 1);

const children = [
  Bun.spawn(["bun", "apps/api/src/index.ts"], { cwd: root, stdout: "inherit", stderr: "inherit" }),
  Bun.spawn(["bun", "apps/worker/src/index.ts"], {
    cwd: root,
    stdout: "inherit",
    stderr: "inherit",
  }),
];
for (const signal of ["SIGINT", "SIGTERM"] as const) {
  process.on(signal, () => {
    for (const child of children) child.kill();
    process.exit(0);
  });
}
await Promise.race(children.map((child) => child.exited));
for (const child of children) child.kill();
process.exit(1);
