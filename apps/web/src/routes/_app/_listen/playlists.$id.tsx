import { useState } from "react";
import { createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import {
  CheckCircleIcon,
  DotsThreeVerticalIcon,
  ImageSquareIcon,
  LinkSimpleIcon,
  LockSimpleIcon,
  PlusCircleIcon,
  TrashIcon,
  UsersThreeIcon,
} from "@phosphor-icons/react/ssr";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import { toast } from "@ui-sdk/react/toast";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTip } from "@/components/icon-tip";
import { menuContent, menuDanger, menuItem } from "@/components/menu-styles";
import { EditableCover, PlaylistCoverDialog } from "@/features/collection/playlist-cover";
import { PlaylistName } from "@/features/collection/playlist-name";
import { CollectionHeader } from "@/features/listen/collection-header";
import { GonePage, PlayAll } from "@/features/listen/play-all";
import { TrackList } from "@/features/listen/track-list";
import { trackCount } from "@ondify/shared";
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
  const [pickingCover, setPickingCover] = useState(false);
  const [removing, setRemoving] = useState(false);
  if (!page)
    return <GonePage message="Cette playlist a été supprimée, ou elle n'est plus partagée." />;
  const { playlist, tracks } = page;
  // Someone else's shared playlist: it plays and can be kept, only its owner changes it.
  const mine = playlist.owner === null;
  const source = { label: playlist.name, href: `/playlists/${playlist.id}` };
  const covers = tracks.slice(0, 12).map((track) => ({ id: track.id, cover: track.cover }));
  // The page takes the colour of the picture shown: the one sent, else the chosen tone.
  const picture =
    playlist.cover?.url ??
    (playlist.tone ? null : (covers.find((c) => c.cover)?.cover?.url ?? null));

  const rename = async (name: string) => {
    const result = await callApi(`/playlists/${playlist.id}`, { name }, "PATCH");
    if (!result.ok) return result.message;
    await router.invalidate();
    return null;
  };
  const share = async (shared: boolean) => {
    const result = await callApi(`/playlists/${playlist.id}/share`, { shared }, "PUT");
    if (!result.ok) return void toast(result.message);
    toast(
      shared
        ? `« ${playlist.name} » est partagée avec tes proches`
        : `« ${playlist.name} » n'est plus partagée`,
    );
    await router.invalidate();
  };
  const copyLink = async () => {
    const link = `${window.location.origin}/playlists/${playlist.id}`;
    const copied = await navigator.clipboard?.writeText(link).then(
      () => true,
      () => false,
    );
    toast(copied ? "Lien copié" : "Le lien n'a pas pu être copié");
  };
  const keep = async (saved: boolean) => {
    const result = await callApi(
      `/playlists/${playlist.id}/save`,
      undefined,
      saved ? "PUT" : "DELETE",
    );
    if (!result.ok) return void toast(result.message);
    toast(saved ? "Ajoutée à ta bibliothèque" : "Retirée de ta bibliothèque");
    await router.invalidate();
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
        kind={playlist.shared ? "Playlist partagée" : "Playlist"}
        name={playlist.name}
        title={
          mine ? <PlaylistName key={playlist.id} name={playlist.name} rename={rename} /> : undefined
        }
        detail={[playlist.owner, trackCount(playlist.trackCount)].filter(Boolean).join(" · ")}
        image={picture}
        tone={playlist.tone ?? toneFor(playlist.id)}
        art={
          <EditableCover
            playlist={playlist}
            covers={covers}
            onEdit={mine ? () => setPickingCover(true) : undefined}
          />
        }
        // The name changes where it stands; the cover, sharing and removing sit in the menu.
        corner={
          mine && (
            <Menu>
              <IconTip
                label="Plus d'options"
                render={<MenuTrigger />}
                className="absolute top-0 right-0 grid size-10 place-items-center rounded-full text-text-2 hover:bg-hover hover:text-text"
              >
                <DotsThreeVerticalIcon size={22} weight="bold" aria-hidden="true" />
              </IconTip>
              <MenuContent className={menuContent}>
                <MenuItem onSelect={() => setPickingCover(true)} className={menuItem}>
                  <ImageSquareIcon size={18} aria-hidden="true" />
                  Changer la pochette
                </MenuItem>
                {playlist.shared ? (
                  <>
                    <MenuItem onSelect={() => void copyLink()} className={menuItem}>
                      <LinkSimpleIcon size={18} aria-hidden="true" />
                      Copier le lien
                    </MenuItem>
                    <MenuItem onSelect={() => void share(false)} className={menuItem}>
                      <LockSimpleIcon size={18} aria-hidden="true" />
                      Ne plus partager
                    </MenuItem>
                  </>
                ) : (
                  <MenuItem onSelect={() => void share(true)} className={menuItem}>
                    <UsersThreeIcon size={18} aria-hidden="true" />
                    Partager avec tes proches
                  </MenuItem>
                )}
                <MenuItem onSelect={() => setRemoving(true)} className={menuDanger}>
                  <TrashIcon size={18} aria-hidden="true" />
                  Supprimer
                </MenuItem>
              </MenuContent>
            </Menu>
          )
        }
      />
      <PlayAll tracks={tracks} source={source}>
        {!mine && (
          <IconTip
            label={playlist.saved ? "Retirer de ta bibliothèque" : "Ajouter à ta bibliothèque"}
            data-saved={playlist.saved || undefined}
            onClick={() => void keep(!playlist.saved)}
            className="grid size-11 flex-none place-items-center rounded-full text-text-2 hover:bg-hover hover:text-text data-saved:text-accent-text"
          >
            {playlist.saved ? (
              <CheckCircleIcon weight="fill" size={26} aria-hidden="true" />
            ) : (
              <PlusCircleIcon size={26} aria-hidden="true" />
            )}
          </IconTip>
        )}
      </PlayAll>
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
          {mine
            ? "Cette playlist est vide. Ajoute des morceaux depuis leur menu, avec « Ajouter à une playlist »."
            : "Cette playlist est vide pour l'instant."}
        </p>
      ) : (
        <TrackList
          tracks={tracks}
          source={source}
          playlist={mine ? { id: playlist.id, name: playlist.name } : undefined}
        />
      )}
      <PlaylistCoverDialog
        playlist={playlist}
        covers={covers}
        open={pickingCover}
        onOpenChange={setPickingCover}
      />
    </>
  );
}
