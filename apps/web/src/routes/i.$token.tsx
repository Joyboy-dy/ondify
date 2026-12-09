import { createFileRoute } from "@tanstack/react-router";
import { LinkPage } from "@/features/auth/link-page";
import { leaveIfSignedIn } from "@/features/auth/leave-if-signed-in";
import { loadLinkInfo } from "@/features/auth/load-link-info";

export const Route = createFileRoute("/i/$token")({
  beforeLoad: () => leaveIfSignedIn(),
  loader: ({ params }) => loadLinkInfo(params.token),
  head: () => ({ meta: [{ title: "Rejoindre · Ondify" }] }),
  component: JoinPage,
});

function JoinPage() {
  return <LinkPage token={Route.useParams().token} info={Route.useLoaderData()} />;
}
