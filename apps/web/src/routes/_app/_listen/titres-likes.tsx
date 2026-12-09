import { createFileRoute } from "@tanstack/react-router";
import { LikedCover } from "@/features/collection/liked-cover";
import { CollectionHeader } from "@/features/listen/collection-header";
import { PlayAll } from "@/features/listen/play-all";
import { TrackList } from "@/features/listen/track-list";
import { trackCount } from "@ondify/shared";
import { getLikedTracks } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/titres-likes")({
  loader: () => getLikedTracks(),
  head: () => ({ meta: [{ title: "Titres likés · Ondify" }] }),
  component: LikedPage,
});

const SOURCE = { label: "Titres likés", href: "/titres-likes" };
/** The deep end of the liked gradient, washed over the page. */
const LIKED_TONE = "#8a4a32";

function LikedPage() {
  const tracks = Route.useLoaderData();
  return (
    <>
      <CollectionHeader
        kind="Playlist"
        name="Titres likés"
        detail={trackCount(tracks.length)}
        image={null}
        tone={LIKED_TONE}
        art={
          <LikedCover
            size={72}
            className="size-40 flex-none rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
          />
        }
      />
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
