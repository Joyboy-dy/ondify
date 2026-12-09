import { AI_CATEGORY_KEY } from "@ondify/shared";
import { prisma } from "./db";

let aiId: string | undefined;

/** The IA category's id. A migration creates it and it is never deleted, so it is read once. */
export async function aiCategory(): Promise<string> {
  aiId ??= (await prisma.category.findUniqueOrThrow({ where: { key: AI_CATEGORY_KEY } })).id;
  return aiId;
}

/** The categories a sheet saves: those chosen, with IA added or taken off by the switch. */
export function sheetCategories(chosen: string[], isAi: boolean, ai: string): string[] {
  const others = [...new Set(chosen)].filter((id) => id !== ai);
  return isAi ? [...others, ai] : others;
}
