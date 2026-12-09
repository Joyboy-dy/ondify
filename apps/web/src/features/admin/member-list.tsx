import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { ArrowCounterClockwiseIcon, KeyIcon, ProhibitIcon } from "@phosphor-icons/react/ssr";
import { toast } from "@ui-sdk/react/toast";
import {
  canManageUser,
  roleLabels,
  type CreatedLink,
  type MemberRow,
  type Role,
} from "@ondify/shared";
import { ConfirmAction } from "@/components/confirm-action";
import { Face } from "@/components/face";
import { IconTip, iconButton } from "@/components/icon-tip";
import { LinkReady } from "@/features/admin/link-ready";
import { callApi, formatDay } from "@/lib/api";

/** The accounts of Équipe or Auditeurs, with what the viewer may do to each one. */
export function MemberList({
  members,
  viewer,
  label,
  showRole = true,
}: {
  members: MemberRow[];
  viewer: { id: string; role: Role };
  label: string;
  /** Off where everyone has the same role: only a removed access is said. */
  showRole?: boolean;
}) {
  const router = useRouter();
  const [reset, setReset] = useState<(CreatedLink & { name: string }) | null>(null);
  // The member stays named while the question fades out.
  const [removing, setRemoving] = useState<MemberRow | null>(null);
  const [asking, setAsking] = useState(false);

  const createResetLink = async (member: MemberRow) => {
    const result = await callApi<CreatedLink>(`/admin/members/${member.id}/reset-link`, {});
    if (!result.ok) return void toast(result.message);
    setReset({ ...result.data, name: member.name });
  };

  const setAccess = async (member: MemberRow, allowed: boolean) => {
    const result = await callApi(`/admin/members/${member.id}/access`, { allowed });
    toast(
      result.ok
        ? allowed
          ? `${member.name} a de nouveau accès`
          : `${member.name} n'a plus accès`
        : result.message,
    );
    await router.invalidate();
  };

  return (
    <>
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

      <ul aria-label={label} className="m-0 flex list-none flex-col p-0">
        {members.map((member) => {
          const manageable = member.id !== viewer.id && canManageUser(viewer.role, member.role);
          return (
            <li
              key={member.id}
              className="flex min-h-16 items-center gap-3 rounded-[10px] px-3 py-2 hover:bg-hover"
            >
              <Face seed={member.id} className="size-10 flex-none" />
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="truncate text-sm leading-5 font-medium">
                  {member.name}
                  {member.id === viewer.id && (
                    <span className="font-normal text-muted"> · toi</span>
                  )}
                </span>
                <span className="truncate text-xs leading-4 text-muted">{member.email}</span>
              </span>
              <span
                className={`hidden w-36 flex-none text-sm leading-5 sm:block ${member.banned ? "text-muted" : "text-text-2"}`}
              >
                {member.banned ? "Accès retiré" : showRole ? roleLabels[member.role] : null}
              </span>
              <span className="flex w-[84px] flex-none justify-end">
                {manageable && !member.banned && (
                  <>
                    <IconTip label="Lien de mot de passe" onClick={() => createResetLink(member)}>
                      <KeyIcon size={20} aria-hidden="true" />
                    </IconTip>
                    <IconTip
                      label="Retirer l'accès"
                      onClick={() => {
                        setRemoving(member);
                        setAsking(true);
                      }}
                      className={`${iconButton} hover:!text-danger`}
                    >
                      <ProhibitIcon size={20} aria-hidden="true" />
                    </IconTip>
                  </>
                )}
                {manageable && member.banned && (
                  <IconTip label="Rendre l'accès" onClick={() => void setAccess(member, true)}>
                    <ArrowCounterClockwiseIcon size={20} aria-hidden="true" />
                  </IconTip>
                )}
              </span>
            </li>
          );
        })}
      </ul>

      <ConfirmAction
        open={asking}
        onOpenChange={setAsking}
        title={`Retirer l'accès de ${removing?.name ?? ""} ?`}
        description="Sa session se ferme tout de suite et la connexion lui sera refusée. Tu pourras rendre l'accès plus tard."
        confirmLabel="Retirer l'accès"
        onConfirm={() => removing && void setAccess(removing, false)}
      />
    </>
  );
}
