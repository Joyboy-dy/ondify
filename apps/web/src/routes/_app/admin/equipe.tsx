import { Link, createFileRoute } from "@tanstack/react-router";
import { LinkSimpleIcon } from "@phosphor-icons/react/ssr";
import { primaryAction } from "@/components/primary-button";
import { MemberList } from "@/features/admin/member-list";
import { getMembers } from "@/server/viewer.functions";

export const Route = createFileRoute("/_app/admin/equipe")({
  loader: () => getMembers(),
  head: () => ({ meta: [{ title: "Équipe · Admin · Ondify" }] }),
  component: TeamPage,
});

function TeamPage() {
  const members = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">Équipe</h1>
          <Link to="/admin/invitations" className={primaryAction}>
            <LinkSimpleIcon size={18} aria-hidden="true" />
            Inviter
          </Link>
        </div>
        <p className="m-0 text-sm leading-5 text-muted">
          Les personnes qui gèrent la bibliothèque. Un mot de passe oublié se règle par un lien que
          tu leur envoies.{" "}
          <Link to="/admin/auditeurs" className="text-text-2 underline underline-offset-4">
            Voir les auditeurs
          </Link>
        </p>
      </div>
      <MemberList members={members} viewer={viewer} label="Membres de l'équipe" />
    </>
  );
}
