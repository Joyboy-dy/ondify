import { useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { CaretRightIcon, DotsThreeIcon } from "@phosphor-icons/react/ssr";
import {
  Menu,
  MenuContent,
  MenuItem,
  MenuSub,
  MenuSubContent,
  MenuSubTrigger,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { toast } from "@ui-sdk/react/toast";
import type { PlaylistRow, TrackCard } from "@ondify/shared";
import { menuContent, menuItem } from "@/components/menu-styles";
import { setExpanded } from "@/features/player/player-store";
import { callApi } from "@/lib/api";
import { NameDialog } from "@/components/name-dialog";
import { setLiked, useLiked } from "./likes";
import { PlaylistChoices, usePlaylistChoices } from "./playlist-choices";

/** Where the track sits, when the menu opens from its playlist's page. */
export type PlaylistPlace = { id: string; name: string; first: boolean; last: boolean };

const item = menuItem;
const content = menuContent;

/** "⋯" beside a track: like it, add it to a playlist, and on a playlist's page, order it. In a list,
 *  `select` starts picking several tracks, for touch screens that have no Ctrl+click. */
export function TrackMenu({
  track,
  place,
  select,
  className = "",
}: {
  track: TrackCard;
  place?: PlaylistPlace;
  select?: () => void;
  className?: string;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const liked = useLiked(track.id);
  const choices = usePlaylistChoices();
  const [creating, setCreating] = useState(false);

  const after = async (result: { ok: boolean; message?: string }, success?: string) => {
    if (!result.ok) return void toast(result.message ?? "");
    if (success) toast(success);
    await router.invalidate();
  };

  const like = async () => {
    const error = await setLiked(track.id, !liked);
    await after(
      { ok: error === null, message: error ?? undefined },
      liked ? "Retiré des titres likés" : "Ajouté aux titres likés",
    );
  };

  const addTo = async (playlist: PlaylistRow) => {
    const result = await callApi<{ added: number; name: string }>(
      `/playlists/${playlist.id}/tracks`,
      { trackIds: [track.id] },
    );
    if (!result.ok) return void toast(result.message);
    const name = result.data.name;
    await after(result, result.data.added ? `Ajouté à « ${name} »` : `Déjà dans « ${name} »`);
  };

  const create = async (name: string) => {
    const result = await callApi<{ id: string; name: string }>("/playlists", {
      name,
      trackIds: [track.id],
    });
    if (!result.ok) return result.message;
    await after(result, `Ajouté à « ${result.data.name} »`);
    return null;
  };

  const artist = track.artist;
  const inPlaylist = place ? `/playlists/${place.id}/tracks/${encodeURIComponent(track.id)}` : "";

  return (
    <>
      <Menu onOpenChange={choices.load}>
        <MenuTrigger
          aria-label={`Plus d'options pour ${track.title}`}
          className={`grid size-9 flex-none place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text ${className}`}
        >
          <DotsThreeIcon size={20} weight="bold" aria-hidden="true" />
        </MenuTrigger>
        <MenuContent className={content}>
          <MenuItem onSelect={() => void like()} className={item}>
            {liked ? "Retirer des titres likés" : "Ajouter aux titres likés"}
          </MenuItem>
          <MenuSub>
            <MenuSubTrigger className={item}>
              Ajouter à une playlist
              <CaretRightIcon size={14} aria-hidden="true" className="ml-auto text-muted" />
            </MenuSubTrigger>
            <MenuSubContent className={content}>
              <PlaylistChoices
                playlists={choices.playlists}
                pick={(playlist) => void addTo(playlist)}
                create={() => setCreating(true)}
              />
            </MenuSubContent>
          </MenuSub>
          {select ? (
            <MenuItem onSelect={select} className={item}>
              Sélectionner
            </MenuItem>
          ) : null}
          {place ? (
            <>
              <MenuItem
                onSelect={() =>
                  void callApi(
                    `/playlists/${place.id}/tracks`,
                    { trackIds: [track.id] },
                    "DELETE",
                  ).then((result) => after(result, `Retiré de « ${place.name} »`))
                }
                className={item}
              >
                Retirer de cette playlist
              </MenuItem>
              <MenuItem
                disabled={place.first}
                onSelect={() =>
                  void callApi(`${inPlaylist}/move`, { direction: "up" }).then((r) => after(r))
                }
                className={item}
              >
                Monter
              </MenuItem>
              <MenuItem
                disabled={place.last}
                onSelect={() =>
                  void callApi(`${inPlaylist}/move`, { direction: "down" }).then((r) => after(r))
                }
                className={item}
              >
                Descendre
              </MenuItem>
            </>
          ) : null}
          {artist ? (
            <MenuItem
              onSelect={() => {
                // From the full player, the page shows once the player steps aside.
                setExpanded(false);
                void navigate({ to: "/artistes/$id", params: { id: artist.id } });
              }}
              className={item}
            >
              Voir l'artiste
            </MenuItem>
          ) : null}
        </MenuContent>
      </Menu>
      <NameDialog
        open={creating}
        onOpenChange={setCreating}
        title="Nouvelle playlist"
        saveLabel="Créer"
        save={create}
      />
    </>
  );
}
