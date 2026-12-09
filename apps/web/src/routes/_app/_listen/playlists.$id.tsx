import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { toast } from "@ui-sdk/react/toast";
import { ConfirmAction } from "@/components/confirm-action";
import { PlaylistDialog } from "@/features/collection/playlist-dialog";
import { CategoryCover } from "@/features/listen/category-art";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList, trackCount } from "@/features/listen/track-list";
import { callApi } from "@/lib/api";
import { getPlaylist } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/playlists/$id")({
  loader: ({ params }) => getPlaylist({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.playlist.name ?? "Playlist"} · Ondify` }],
  }),
  component: PlaylistPage,
});

function PlaylistPage() {
  const page = Route.useLoaderData();
  const router = useRouter();
  const navigate = useNavigate();
  const [renaming, setRenaming] = useState(false);
  if (!page) return <GonePage message="Cette playlist a été supprimée." />;
  const { playlist, tracks } = page;
  const source = { label: playlist.name, href: `/playlists/${playlist.id}` };

  const rename = async (name: string) => {
    const result = await callApi(`/playlists/${playlist.id}`, { name }, "PATCH");
    if (!result.ok) return result.message;
    await router.invalidate();
    return null;
  };
  const remove = async () => {
    const result = await callApi(`/playlists/${playlist.id}`, undefined, "DELETE");
    if (!result.ok) return void toast(result.message);
    toast(`« ${playlist.name} » supprimée`);
    await navigate({ to: "/" });
    await router.invalidate();
  };

  return (
    <>
      <div className="flex flex-wrap items-end gap-8">
        <CategoryCover
          id={playlist.id}
          covers={tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }))}
          className="size-40 flex-none !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
        />
        <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1">
          <span className="text-sm leading-5 text-text-2">Playlist</span>
          <h1 className="m-0 text-[32px] leading-10 font-medium [overflow-wrap:anywhere] md:text-[40px] md:leading-[48px]">
            {playlist.name}
          </h1>
          <p className="m-0 text-sm leading-5 text-muted">{trackCount(playlist.trackCount)}</p>
        </div>
      </div>
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2">
        <PlayAll tracks={tracks} source={source} />
        <div className="flex items-center">
          <button type="button" onClick={() => setRenaming(true)} className="row-action">
            Renommer
          </button>
          <ConfirmAction
            label="Supprimer"
            title={`Supprimer « ${playlist.name} » ?`}
            description="La playlist disparaît. Ses morceaux restent dans la bibliothèque."
            confirmLabel="Supprimer"
            onConfirm={() => void remove()}
          />
        </div>
      </div>
      {tracks.length === 0 ? (
        <p className="m-0 text-muted">
          Cette playlist est vide. Ajoute des morceaux depuis leur menu, avec « Ajouter à une
          playlist ».
        </p>
      ) : (
        <TrackList
          tracks={tracks}
          source={source}
          playlist={{ id: playlist.id, name: playlist.name }}
        />
      )}
      <PlaylistDialog
        key={playlist.name}
        open={renaming}
        onOpenChange={setRenaming}
        title="Renommer la playlist"
        name={playlist.name}
        saveLabel="Enregistrer"
        save={rename}
      />
    </>
  );
}
