import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { canManageUser, roleLabels, type CreatedLink, type MemberRow } from "@ondify/shared";
import { ConfirmAction } from "@/components/confirm-action";
import { Face } from "@/components/face";
import { FormAlert } from "@/components/form-alert";
import { LinkReady } from "@/features/admin/link-ready";
import { callApi, formatDay } from "@/lib/api";
import { getMembers } from "@/server/viewer.functions";

export const Route = createFileRoute("/_app/admin/equipe")({
  loader: () => getMembers(),
  head: () => ({ meta: [{ title: "Équipe · Admin · Ondify" }] }),
  component: TeamPage,
});

function TeamPage() {
  const members = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const router = useRouter();
  const [reset, setReset] = useState<(CreatedLink & { name: string }) | null>(null);
  const [error, setError] = useState<string | null>(null);

  const createResetLink = async (member: MemberRow) => {
    const result = await callApi<CreatedLink>(`/admin/members/${member.id}/reset-link`, {});
    if (!result.ok) return setError(result.message);
    setError(null);
    setReset({ ...result.data, name: member.name });
  };

  const setAccess = async (member: MemberRow, allowed: boolean) => {
    const result = await callApi(`/admin/members/${member.id}/access`, { allowed });
    setError(result.ok ? null : result.message);
    await router.invalidate();
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Équipe</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Les personnes qui ont un compte. Un mot de passe oublié se règle par un lien que tu leur
          envoies.
        </p>
      </div>

      {reset && (
        <section
          aria-label="Lien de mot de passe"
          className="rounded-2xl border border-line bg-surface p-6"
        >
          <LinkReady
            url={reset.url}
            note={`Pour ${reset.name}, qui choisira un nouveau mot de passe. Il sert une fois et expire le ${formatDay(reset.expiresAt)}.`}
          />
        </section>
      )}

      <FormAlert message={error} />

      <ul aria-label="Comptes" className="m-0 flex list-none flex-col p-0">
        {members.map((member) => {
          const manageable = member.id !== viewer.id && canManageUser(viewer.role, member.role);
          return (
            <li
              key={member.id}
              className="grid min-h-16 grid-cols-1 items-center gap-x-6 gap-y-1 rounded-[10px] px-3 py-3 hover:bg-hover md:grid-cols-[minmax(0,1fr)_140px_300px]"
            >
              <div className="flex min-w-0 items-center gap-3">
                <Face seed={member.id} className="size-10 flex-none" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">
                    {member.name}
                    {member.id === viewer.id && (
                      <span className="font-normal text-muted"> · toi</span>
                    )}
                  </span>
                  <span className="truncate text-xs leading-4 text-muted">{member.email}</span>
                </span>
              </div>
              <span className={`text-sm leading-5 ${member.banned ? "text-muted" : "text-text-2"}`}>
                {member.banned ? "Accès retiré" : roleLabels[member.role]}
              </span>
              <div className="-ml-3 flex flex-wrap gap-1 md:ml-0 md:justify-end">
                {manageable && !member.banned && (
                  <>
                    <Button onClick={() => createResetLink(member)} className="row-action">
                      Lien de mot de passe
                    </Button>
                    <ConfirmAction
                      label="Retirer l'accès"
                      title={`Retirer l'accès de ${member.name} ?`}
                      description="Sa session se ferme tout de suite et la connexion lui sera refusée. Tu pourras rendre l'accès plus tard."
                      confirmLabel="Retirer l'accès"
                      onConfirm={() => void setAccess(member, false)}
                    />
                  </>
                )}
                {manageable && member.banned && (
                  <Button onClick={() => setAccess(member, true)} className="row-action">
                    Rendre l'accès
                  </Button>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
