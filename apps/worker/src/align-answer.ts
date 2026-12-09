import type { LyricLine } from "@ondify/shared";
import { z } from "zod";

const answerSchema = z.object({
  times: z.array(z.number().int().min(0)),
  doubts: z.array(z.number().int().min(0)),
});

/** The align service's answer laid on the lines it was sent, or null when it does not fit them. */
export function placeLines(
  lines: LyricLine[],
  answer: unknown,
): { lines: LyricLine[]; doubts: number[] } | null {
  const parsed = answerSchema.safeParse(answer);
  if (!parsed.success || parsed.data.times.length !== lines.length) return null;
  const { times, doubts } = parsed.data;
  return {
    lines: lines.map((line, index) => ({ text: line.text, timeMs: times[index] ?? 0 })),
    doubts: [...new Set(doubts)].filter((index) => index < lines.length).sort((a, b) => a - b),
  };
}
