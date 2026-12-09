import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { DotsThreeVerticalIcon, PencilSimpleIcon, TrashIcon } from "@phosphor-icons/react/ssr";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { toast } from "@ui-sdk/react/toast";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTip } from "@/components/icon-tip";
import { menuContent, menuDanger, menuItem } from "@/components/menu-styles";
import { NameDialog } from "@/components/name-dialog";
import { PlaylistName } from "@/features/collection/playlist-name";
import { CategoryCover } from "@/features/listen/category-art";
import { CollectionHeader } from "@/features/listen/collection-header";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList, trackCount } from "@/features/listen/track-list";
import { callApi } from "@/lib/api";
import { toneFor } from "@/lib/generated-art";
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
  const [removing, setRemoving] = useState(false);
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
      <CollectionHeader
        kind="Playlist"
        name={playlist.name}
        title={<PlaylistName key={playlist.id} name={playlist.name} rename={rename} />}
        detail={trackCount(playlist.trackCount)}
        image={tracks.find((track) => track.cover)?.cover?.url ?? null}
        tone={toneFor(playlist.id)}
        art={
          <CategoryCover
            id={playlist.id}
            covers={tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }))}
            className="size-40 flex-none !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)] md:size-[200px]"
          />
        }
        // Changing or removing the playlist sits apart from playing it, in its corner menu.
        corner={
          <Menu>
            <IconTip
              label="Plus d'options"
              render={<MenuTrigger />}
              className="absolute top-0 right-0 grid size-10 place-items-center rounded-full text-text-2 hover:bg-hover hover:text-text"
            >
              <DotsThreeVerticalIcon size={22} weight="bold" aria-hidden="true" />
            </IconTip>
            <MenuContent className={menuContent}>
              <MenuItem onSelect={() => setRenaming(true)} className={menuItem}>
                <PencilSimpleIcon size={18} aria-hidden="true" />
                Modifier
              </MenuItem>
              <MenuItem onSelect={() => setRemoving(true)} className={menuDanger}>
                <TrashIcon size={18} aria-hidden="true" />
                Supprimer
              </MenuItem>
            </MenuContent>
          </Menu>
        }
      />
      <PlayAll tracks={tracks} source={source} />
      <ConfirmAction
        open={removing}
        onOpenChange={setRemoving}
        title={`Supprimer « ${playlist.name} » ?`}
        description="La playlist disparaît. Ses morceaux restent dans la bibliothèque."
        confirmLabel="Supprimer"
        onConfirm={() => void remove()}
      />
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
      <NameDialog
        key={playlist.name}
        open={renaming}
        onOpenChange={setRenaming}
        title="Modifier la playlist"
        name={playlist.name}
        saveLabel="Enregistrer"
        save={rename}
      />
    </>
  );
}
