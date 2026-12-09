import { useState } from "react";
import { useNavigate, useRouter } from "@tanstack/react-router";
import { CaretRightIcon, DotsThreeIcon, PlusIcon } from "@phosphor-icons/react/ssr";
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
import { setExpanded } from "@/features/player/player-store";
import { callApi } from "@/lib/api";
import { setLiked, useLiked } from "./likes";
import { PlaylistDialog } from "./playlist-dialog";

/** Where the track sits, when the menu opens from its playlist's page. */
export type PlaylistPlace = { id: string; name: string; first: boolean; last: boolean };

const item =
  "flex h-10 flex-none items-center gap-3 rounded-lg px-3 text-sm leading-5 text-text outline-none data-disabled:opacity-45 data-highlighted:bg-hover";
const content =
  "glass z-50 flex max-h-[min(420px,var(--available-height))] max-w-[min(320px,calc(100vw-24px))] min-w-56 flex-col overflow-y-auto rounded-xl p-1.5 shadow-[0_16px_48px_rgb(0_0_0/0.35)]";

/** "⋯" beside a track: like it, add it to a playlist, and on a playlist's page, order it. */
export function TrackMenu({
  track,
  place,
  className = "",
}: {
  track: TrackCard;
  place?: PlaylistPlace;
  className?: string;
}) {
  const router = useRouter();
  const navigate = useNavigate();
  const liked = useLiked(track.id);
  // Read on each opening: a playlist made elsewhere shows at once. A string is the error.
  const [playlists, setPlaylists] = useState<PlaylistRow[] | string | null>(null);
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
    const result = await callApi<{ added: boolean; name: string }>(
      `/playlists/${playlist.id}/tracks`,
      { trackId: track.id },
    );
    if (!result.ok) return void toast(result.message);
    const name = result.data.name;
    await after(result, result.data.added ? `Ajouté à « ${name} »` : `Déjà dans « ${name} »`);
  };

  const create = async (name: string) => {
    const result = await callApi<{ id: string; name: string }>("/playlists", {
      name,
      trackId: track.id,
    });
    if (!result.ok) return result.message;
    await after(result, `Ajouté à « ${result.data.name} »`);
    return null;
  };

  const artist = track.artist;
  const inPlaylist = place ? `/playlists/${place.id}/tracks/${encodeURIComponent(track.id)}` : "";

  return (
    <>
      <Menu
        onOpenChange={(open) => {
          if (!open) return;
          void callApi<PlaylistRow[]>("/playlists").then((result) =>
            setPlaylists(result.ok ? result.data : result.message),
          );
        }}
      >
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
              <MenuItem onSelect={() => setCreating(true)} className={item}>
                <PlusIcon size={16} aria-hidden="true" />
                Nouvelle playlist
              </MenuItem>
              {playlists === null ? (
                <MenuItem disabled className={item}>
                  Chargement…
                </MenuItem>
              ) : typeof playlists === "string" ? (
                <MenuItem disabled className={item}>
                  {playlists}
                </MenuItem>
              ) : (
                playlists.map((playlist) => (
                  <MenuItem
                    key={playlist.id}
                    onSelect={() => void addTo(playlist)}
                    className={item}
                  >
                    <span className="truncate">{playlist.name}</span>
                  </MenuItem>
                ))
              )}
            </MenuSubContent>
          </MenuSub>
          {place ? (
            <>
              <MenuItem
                onSelect={() =>
                  void callApi(inPlaylist, undefined, "DELETE").then((result) =>
                    after(result, `Retiré de « ${place.name} »`),
                  )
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
      <PlaylistDialog
        open={creating}
        onOpenChange={setCreating}
        title="Nouvelle playlist"
        saveLabel="Créer"
        save={create}
      />
    </>
  );
}
