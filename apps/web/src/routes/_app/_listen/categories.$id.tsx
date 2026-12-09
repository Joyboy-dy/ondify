import { createFileRoute } from "@tanstack/react-router";
import { CategoryCover, categoryName } from "@/features/listen/category-art";
import { CollectionHeader } from "@/features/listen/collection-header";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList } from "@/features/listen/track-list";
import { trackCount } from "@ondify/shared";
import { toneFor } from "@/lib/generated-art";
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
  const name = categoryName(category);
  return (
    <>
      <CollectionHeader
        kind="Catégorie"
        name={name}
        detail={trackCount(category.trackCount)}
        image={category.cover?.url ?? tracks.find((track) => track.cover)?.cover?.url ?? null}
        tone={toneFor(category.id)}
        art={
          <CategoryCover
            id={category.id}
            cover={category.cover}
            covers={tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }))}
            className="size-40 flex-none !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
          />
        }
      />
      <PlayAll tracks={tracks} source={{ label: name, href: `/categories/${category.id}` }} />
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">Rien à écouter dans cette catégorie pour l'instant.</p>
      ) : (
        <TrackList tracks={tracks} source={{ label: name, href: `/categories/${category.id}` }} />
      )}
    </>
  );
}
