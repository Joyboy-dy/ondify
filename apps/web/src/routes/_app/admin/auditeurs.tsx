import { useCallback } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { LinkSimpleIcon } from "@phosphor-icons/react/ssr";
import { listQuerySchema } from "@ondify/shared";
import { ListSearch, Pager } from "@/components/list-tools";
import { primaryAction } from "@/components/primary-button";
import { MemberList } from "@/features/admin/member-list";
import { getListeners } from "@/server/viewer.functions";

export const Route = createFileRoute("/_app/admin/auditeurs")({
  validateSearch: listQuerySchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getListeners({ data: deps }),
  head: () => ({ meta: [{ title: "Auditeurs · Admin · Ondify" }] }),
  component: ListenersPage,
});

function ListenersPage() {
  const { rows, total, page, pageSize } = Route.useLoaderData();
  const { q = "" } = Route.useSearch();
  const { viewer } = Route.useRouteContext();
  const navigate = Route.useNavigate();
  const search = useCallback(
    (text: string) => void navigate({ search: { q: text || undefined }, replace: true }),
    [navigate],
  );
  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">Auditeurs</h1>
          <Link to="/admin/invitations" className={primaryAction}>
            <LinkSimpleIcon size={18} aria-hidden="true" />
            Inviter
          </Link>
        </div>
        <p className="m-0 text-sm leading-5 text-muted">
          Les proches qui écoutent, les plus récents d'abord.
        </p>
      </div>
      <ListSearch
        value={q}
        label="Chercher un auditeur"
        placeholder="Un nom, une adresse e-mail"
        onSearch={search}
      />
      <section aria-label="Auditeurs" className="flex flex-col gap-2">
        {rows.length === 0 ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">
            {q
              ? `Aucun auditeur ne correspond à « ${q} ».`
              : "Aucun auditeur pour l'instant : un proche invité crée son compte depuis le lien reçu."}
          </p>
        ) : (
          <MemberList members={rows} viewer={viewer} label="Liste des auditeurs" showRole={false} />
        )}
        <Pager
          page={page}
          total={total}
          pageSize={pageSize}
          label="Pages des auditeurs"
          onPage={(next) => {
            void navigate({ search: (prev) => ({ ...prev, page: next === 1 ? undefined : next }) });
            window.scrollTo({ top: 0 });
          }}
        />
      </section>
    </>
  );
}
