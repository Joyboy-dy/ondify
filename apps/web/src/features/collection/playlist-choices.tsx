import { useState } from "react";
import { PlusIcon } from "@phosphor-icons/react/ssr";
import { MenuItem } from "@ui-sdk/react/menu";
import type { PlaylistRow } from "@ondify/shared";
import { menuItem } from "@/components/menu-styles";
import { callApi } from "@/lib/api";

type Playlists = PlaylistRow[] | string | null;

/** Makes a playlist, already holding these tracks when some are given. */
export const createPlaylist = (name: string, trackIds?: string[]) =>
  callApi<{ id: string; name: string }>("/playlists", { name, trackIds });

/** The listener's playlists for a menu, read on each opening: one made elsewhere shows at once.
 *  A string is the error. */
export function usePlaylistChoices() {
  const [playlists, setPlaylists] = useState<Playlists>(null);
  const load = (open: boolean) => {
    if (!open) return;
    void callApi<PlaylistRow[]>("/playlists").then((result) =>
      setPlaylists(result.ok ? result.data : result.message),
    );
  };
  return { playlists, load };
}

/** "Nouvelle playlist", then each playlist but `except`, as the items of a menu. */
export function PlaylistChoices({
  playlists,
  pick,
  create,
  except,
}: {
  playlists: Playlists;
  pick: (playlist: PlaylistRow) => void;
  create: () => void;
  except?: string;
}) {
  return (
    <>
      <MenuItem onSelect={create} className={menuItem}>
        <PlusIcon size={16} aria-hidden="true" />
        Nouvelle playlist
      </MenuItem>
      {playlists === null || typeof playlists === "string" ? (
        <MenuItem disabled className={menuItem}>
          {playlists ?? "Chargement…"}
        </MenuItem>
      ) : (
        playlists
          .filter((playlist) => playlist.id !== except)
          .map((playlist) => (
            <MenuItem key={playlist.id} onSelect={() => pick(playlist)} className={menuItem}>
              <span className="truncate">{playlist.name}</span>
            </MenuItem>
          ))
      )}
    </>
  );
}
