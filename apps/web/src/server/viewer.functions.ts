import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type { InvitationRow, LinkInfo, ListenersPage, MemberRow, Role } from "@ondify/shared";
import { listQuerySchema, toRole } from "@ondify/shared";
import { getFromApi } from "./api";

export type Viewer = { id: string; name: string; email: string; role: Role };

/** The signed-in person, or null. */
export const getViewer = createServerFn({ method: "GET" }).handler(
  async (): Promise<Viewer | null> => {
    const session = await getFromApi<{
      user: { id: string; name: string; email: string; role?: string | null };
    } | null>("/auth/get-session");
    if (!session?.user) return null;
    const { id, name, email, role } = session.user;
    return { id, name, email, role: toRole(role) };
  },
);

export const getLinkInfo = createServerFn({ method: "GET" })
  .validator(z.string().min(1).max(64))
  .handler(
    async ({ data }): Promise<LinkInfo> =>
      (await getFromApi<LinkInfo>(`/links/${encodeURIComponent(data)}`)) ?? { status: "unknown" },
  );

export const getInvitations = createServerFn({ method: "GET" }).handler(
  async () => (await getFromApi<InvitationRow[]>("/admin/invitations")) ?? [],
);

export const getListeners = createServerFn({ method: "GET" })
  .validator(listQuerySchema)
  .handler(async ({ data }): Promise<ListenersPage> => {
    const params = new URLSearchParams();
    if (data.q) params.set("q", data.q);
    if (data.page && data.page > 1) params.set("page", String(data.page));
    const query = params.toString();
    return (
      (await getFromApi<ListenersPage>(`/admin/listeners${query ? `?${query}` : ""}`)) ?? {
        rows: [],
        total: 0,
        page: 1,
        pageSize: 50,
      }
    );
  });

export const getMembers = createServerFn({ method: "GET" }).handler(
  async () => (await getFromApi<MemberRow[]>("/admin/members")) ?? [],
);
