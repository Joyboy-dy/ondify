/** Bytes asked for with the Range header, both ends included. */
export type ByteRange = { start: number; end: number };

/**
 * Reads a single `bytes=` range, as browsers send to seek in audio. Null means "send the whole
 * file" (no header, or a form not served here, like several ranges at once).
 */
export function parseRange(
  header: string | null,
  size: number,
): ByteRange | "unsatisfiable" | null {
  const match = header?.trim().match(/^bytes=(\d*)-(\d*)$/);
  if (!match) return null;
  const [, from = "", to = ""] = match;
  if (from === "" && to === "") return null;
  // "bytes=-500" asks for the last 500 bytes.
  const start = from === "" ? Math.max(0, size - Number(to)) : Number(from);
  const end = from === "" || to === "" ? size - 1 : Math.min(Number(to), size - 1);
  if (start >= size || start > end || (from === "" && Number(to) === 0)) return "unsatisfiable";
  return { start, end };
}
