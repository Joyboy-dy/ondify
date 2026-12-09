import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { invitableRoles, type CreatedLink } from "@ondify/shared";
import { ConfirmAction } from "@/components/confirm-action";
import { FormAlert } from "@/components/form-alert";
import { invitationState } from "@/features/admin/invitation-state";
import { LinkReady } from "@/features/admin/link-ready";
import { callApi, formatDay } from "@/lib/api";
import { getInvitations } from "@/server/viewer.functions";

export const Route = createFileRoute("/_app/admin/invitations")({
  loader: () => getInvitations(),
  head: () => ({ meta: [{ title: "Invitations · Admin · Ondify" }] }),
  component: InvitationsPage,
});

type InvitedRole = "listener" | "admin";
const FOR_ROLE: Record<InvitedRole, string> = { listener: "un auditeur", admin: "un admin" };
const TONE = { pending: "text-accent-text", used: "text-text", closed: "text-muted" } as const;

function InvitationsPage() {
  const invitations = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const router = useRouter();
  const ownRoles = invitableRoles(viewer.role);
  const canInviteAdmin = ownRoles.includes("admin");
  const [role, setRole] = useState<InvitedRole>("listener");
  const [created, setCreated] = useState<(CreatedLink & { role: InvitedRole }) | null>(null);
  const [error, setError] = useState<string | null>(null);
  const now = new Date();

  const create = async () => {
    const result = await callApi<CreatedLink>("/admin/invitations", { role });
    if (!result.ok) return setError(result.message);
    setError(null);
    setCreated({ ...result.data, role });
    await router.invalidate();
  };

  const revoke = async (id: string) => {
    const result = await callApi(`/admin/invitations/${id}/revoke`, {});
    setError(result.ok ? null : result.message);
    await router.invalidate();
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Invitations</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Personne n'entre sans lien. Chaque lien sert une seule fois et expire au bout de 7 jours.
        </p>
      </div>

      <section
        aria-label="Nouveau lien"
        className="flex flex-col gap-6 rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex flex-wrap items-center gap-4">
          {canInviteAdmin ? (
            <>
              <span id="new-link-label">Nouveau lien pour</span>
              <SegmentedControl
                aria-labelledby="new-link-label"
                value={role}
                onValueChange={(value) => setRole(value === "admin" ? "admin" : "listener")}
              >
                <SegmentedControlIndicator />
                <SegmentedControlItem value="listener">{FOR_ROLE.listener}</SegmentedControlItem>
                <SegmentedControlItem value="admin">{FOR_ROLE.admin}</SegmentedControlItem>
              </SegmentedControl>
            </>
          ) : (
            <span>Nouveau lien pour {FOR_ROLE.listener}</span>
          )}
          <Button
            onClick={create}
            className="ml-auto h-11 rounded-[10px] border-0 bg-accent px-5 text-sm font-medium text-on-accent hover:brightness-105"
          >
            Créer le lien
          </Button>
        </div>
        {created && (
          <div className="border-t border-line pt-5">
            <LinkReady
              url={created.url}
              note={`Pour ${FOR_ROLE[created.role]}. Il sert une fois et expire le ${formatDay(created.expiresAt)}. Envoie-le toi-même, par WhatsApp ou par e-mail.`}
            />
          </div>
        )}
      </section>

      <FormAlert message={error} />

      <section aria-labelledby="sent-links" className="flex flex-col gap-2">
        <h2 id="sent-links" className="m-0 mb-2 text-xl leading-7 font-medium">
          Liens envoyés
        </h2>
        {invitations.length === 0 && (
          <p className="m-0 text-sm text-muted">Aucun lien pour l'instant.</p>
        )}
        <ul className="m-0 flex list-none flex-col p-0">
          {invitations.map((row) => {
            const state = invitationState(row, now);
            return (
              <li
                key={row.id}
                className="grid min-h-16 grid-cols-1 items-center gap-x-6 gap-y-1 rounded-[10px] px-3 py-3 hover:bg-hover md:grid-cols-[minmax(0,1fr)_minmax(0,1.6fr)_120px]"
              >
                <div className="flex flex-col">
                  <span className="text-sm leading-5 font-medium">
                    {row.role === "admin" ? "Lien admin" : "Lien auditeur"}
                  </span>
                  <span className="text-xs leading-4 text-muted">
                    créé le {formatDay(row.createdAt)}
                  </span>
                </div>
                <span className={`text-sm leading-5 ${TONE[state.tone]}`}>{state.text}</span>
                <div className="-ml-3 flex md:ml-0 md:justify-end">
                  {state.open && ownRoles.includes(row.role) && (
                    <ConfirmAction
                      label="Révoquer"
                      title="Révoquer ce lien ?"
                      description="Il ne pourra plus servir. Tu pourras en créer un autre quand tu veux."
                      confirmLabel="Révoquer"
                      onConfirm={() => void revoke(row.id)}
                    />
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      </section>
    </>
  );
}
