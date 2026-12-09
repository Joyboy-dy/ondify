import { createFileRoute } from "@tanstack/react-router";
import { LikedCover } from "@/features/collection/liked-cover";
import { PlayAll } from "@/features/listen/play-all";
import { TrackList, trackCount } from "@/features/listen/track-list";
import { getLikedTracks } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/titres-likes")({
  loader: () => getLikedTracks(),
  head: () => ({ meta: [{ title: "Titres likés · Ondify" }] }),
  component: LikedPage,
});

const SOURCE = { label: "Titres likés", href: "/titres-likes" };

function LikedPage() {
  const tracks = Route.useLoaderData();
  return (
    <>
      <div className="flex flex-wrap items-end gap-8">
        <LikedCover
          size={72}
          className="size-40 flex-none rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
        />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1">
          <span className="text-sm leading-5 text-text-2">Playlist</span>
          <h1 className="m-0 text-[32px] leading-10 font-medium md:text-[40px] md:leading-[48px]">
            Titres likés
          </h1>
          <p className="m-0 text-sm leading-5 text-muted">{trackCount(tracks.length)}</p>
        </div>
      </div>
      <PlayAll tracks={tracks} source={SOURCE} />
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">
          Aucun titre liké pour l'instant. Le cœur d'un morceau, ou son menu, l'ajoute ici.
        </p>
      ) : (
        <TrackList tracks={tracks} source={SOURCE} />
      )}
    </>
  );
}
