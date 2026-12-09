import { createFileRoute } from "@tanstack/react-router";
import { CategoryCover } from "@/features/listen/category-art";
import { CollectionHeader } from "@/features/listen/collection-header";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList } from "@/features/listen/track-list";
import { trackCount } from "@ondify/shared";
import { toneFor } from "@/lib/generated-art";
import { getGenre } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/genres/$id")({
  loader: ({ params }) => getGenre({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.genre.name ?? "Genre"} · Ondify` }],
  }),
  component: GenrePage,
});

function GenrePage() {
  const page = Route.useLoaderData();
  if (!page) return <GonePage message="Ce genre a été supprimé." />;
  const { genre, tracks } = page;
  const source = { label: genre.name, href: `/genres/${genre.id}` };
  return (
    <>
      <CollectionHeader
        kind="Genre"
        name={genre.name}
        detail={trackCount(genre.trackCount)}
        image={genre.cover?.url ?? tracks.find((track) => track.cover)?.cover?.url ?? null}
        tone={toneFor(genre.id)}
        art={
          <CategoryCover
            id={genre.id}
            cover={genre.cover}
            covers={tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }))}
            className="size-40 flex-none !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
          />
        }
      />
      <PlayAll tracks={tracks} source={source} />
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">Rien à écouter dans ce genre pour l'instant.</p>
      ) : (
        <TrackList tracks={tracks} source={source} />
      )}
    </>
  );
}
