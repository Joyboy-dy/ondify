import { createFileRoute } from "@tanstack/react-router";
import { LyricsEditor } from "@/features/admin/lyrics-editor";
import { SheetGone } from "@/features/admin/sheet-header";
import { getTrackLyrics } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/bibliotheque/$id_/paroles")({
  loader: ({ params }) => getTrackLyrics({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [{ title: `Paroles · ${loaderData?.track.title ?? "Morceau"} · Admin · Ondify` }],
  }),
  component: LyricsPage,
});

function LyricsPage() {
  const page = Route.useLoaderData();
  const { id } = Route.useParams();
  const back = {
    to: "/admin/bibliotheque/$id",
    params: { id },
    label: "Fiche du morceau",
  } as const;
  if (!page) {
    return (
      <SheetGone
        list={back}
        message="Ce morceau n'existe plus, ou sa conversion n'est pas finie. Retourne à sa fiche."
      />
    );
  }
  return <LyricsEditor key={page.track.id} {...page} back={back} />;
}
