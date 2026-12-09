import { createFileRoute } from "@tanstack/react-router";
import { CategoryCover } from "@/features/listen/category-art";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList, trackCount } from "@/features/listen/track-list";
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
      <div className="flex flex-wrap items-end gap-8">
        <CategoryCover
          id={genre.id}
          cover={genre.cover}
          covers={tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }))}
          className="size-40 flex-none !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
        />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1">
          <span className="text-sm leading-5 text-text-2">Genre</span>
          <h1 className="m-0 text-[32px] leading-10 font-medium md:text-[40px] md:leading-[48px]">
            {genre.name}
          </h1>
          <p className="m-0 text-sm leading-5 text-muted">{trackCount(genre.trackCount)}</p>
        </div>
      </div>
      <PlayAll tracks={tracks} source={source} />
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">Rien à écouter dans ce genre pour l'instant.</p>
      ) : (
        <TrackList tracks={tracks} source={source} />
      )}
    </>
  );
}
