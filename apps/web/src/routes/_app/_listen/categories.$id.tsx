import { createFileRoute } from "@tanstack/react-router";
import { CategoryCover, categoryName } from "@/features/listen/category-art";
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
  const name = categoryName(category);
  return (
    <>
      <div className="flex flex-wrap items-end gap-8">
        <CategoryCover
          id={category.id}
          cover={category.cover}
          covers={tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }))}
          className="size-40 flex-none !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
        />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1">
          <span className="text-sm leading-5 text-text-2">Catégorie</span>
          <h1 className="m-0 text-[32px] leading-10 font-medium md:text-[40px] md:leading-[48px]">
            {name}
          </h1>
          <p className="m-0 text-sm leading-5 text-muted">{trackCount(category.trackCount)}</p>
        </div>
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
