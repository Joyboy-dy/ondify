/**
 * Writes the catalogue into a « paquet Ondify » at the repository's root (kept out of git), or
 * at the path given. Run: `bun run package:export`. Admin · Paquets offers the same download.
 */
import { join } from "node:path";
import { formatBytes } from "@ondify/shared";
import { catalogPackage } from "./catalog-export";
import { prisma } from "./db";

const pack = await catalogPackage();
const out = process.argv[2] ?? join(import.meta.dir, "../../..", pack.name);
// Bun.write(out, new Response(stream)) never finishes on Windows: the chunks are written by hand.
const writer = Bun.file(out).writer();
const reader = pack.stream.getReader();
for (let read = await reader.read(); !read.done; read = await reader.read()) {
  writer.write(read.value);
  await writer.flush();
}
await writer.end();
await prisma.$disconnect();

const { tracks, artists, images } = pack.counts;
console.info(
  `${tracks} morceaux, ${artists} artistes, ${images} images : ${formatBytes(pack.bytes)} dans ${out}`,
);
