import { createFileRoute } from "@tanstack/react-router";
import { LinkPage } from "@/features/auth/link-page";
import { loadLinkInfo } from "@/features/auth/load-link-info";

export const Route = createFileRoute("/reinitialiser/$token")({
  loader: ({ params }) => loadLinkInfo(params.token),
  head: () => ({ meta: [{ title: "Nouveau mot de passe · Ondify" }] }),
  component: ResetPage,
});

function ResetPage() {
  return <LinkPage token={Route.useParams().token} info={Route.useLoaderData()} />;
}
