import type { LinkInfo } from "@ondify/shared";
import { getLinkInfo } from "@/server/viewer.functions";

/** A malformed token fails the server function's validation: show it as an unknown link. */
export const loadLinkInfo = (token: string): Promise<LinkInfo> =>
  getLinkInfo({ data: token }).catch((): LinkInfo => ({ status: "unknown" }));
