import type { InvitationRow } from "@ondify/shared";
import { formatDay } from "@/lib/api";

export type InvitationState = { text: string; tone: "pending" | "used" | "closed"; open: boolean };

/** What a sent link became, in words; only a link still waiting can be revoked. */
export function invitationState(row: InvitationRow, now: Date): InvitationState {
  if (row.revokedAt)
    return { text: `Révoqué le ${formatDay(row.revokedAt)}`, tone: "closed", open: false };
  if (row.usedAt) {
    const who = row.usedByName ?? "un compte supprimé";
    return { text: `Utilisé par ${who} le ${formatDay(row.usedAt)}`, tone: "used", open: false };
  }
  if (new Date(row.expiresAt) <= now)
    return { text: "Expiré sans avoir servi", tone: "closed", open: false };
  return { text: `En attente, expire le ${formatDay(row.expiresAt)}`, tone: "pending", open: true };
}
