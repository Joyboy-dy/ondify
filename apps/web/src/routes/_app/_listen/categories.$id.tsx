import { createFileRoute } from "@tanstack/react-router";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList, trackCount } from "@/features/listen/track-list";
import { getCategory } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/categories/$id")({
  loader: ({ params }) => getCategory({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [
      {
        title: `${loaderData?.category.isAi ? "Catégorie IA" : (loaderData?.category.name ?? "Catégorie")} · Ondify`,
      },
    ],
  }),
  component: CategoryPage,
});

function CategoryPage() {
  const page = Route.useLoaderData();
  if (!page) return <GonePage message="Cette catégorie a été supprimée." />;
  const { category, tracks } = page;
  const name = category.isAi ? "Catégorie IA" : category.name;
  return (
    <>
      <div className="flex flex-col gap-2">
        <span className="text-sm leading-5 text-text-2">Catégorie</span>
        <h1 className="m-0 text-[32px] leading-10 font-medium md:text-[40px] md:leading-[48px]">
          {name}
        </h1>
        <p className="m-0 text-sm leading-5 text-muted">{trackCount(category.trackCount)}</p>
      </div>
      <PlayAll tracks={tracks} source={{ label: name, href: `/categories/${category.id}` }} />
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">Rien à écouter dans cette catégorie pour l'instant.</p>
      ) : (
        <TrackList tracks={tracks} source={{ label: name, href: `/categories/${category.id}` }} />
      )}
    </>
  );
}
