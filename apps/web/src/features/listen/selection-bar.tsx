import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import { ArrowBendUpRightIcon, PlusIcon, TrashIcon, XIcon } from "@phosphor-icons/react/ssr";
import { Menu, MenuContent, MenuTrigger } from "@ui-sdk/react/menu";
import { toast } from "@ui-sdk/react/toast";
import { trackCount } from "@ondify/shared";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTip } from "@/components/icon-tip";
import { menuContent } from "@/components/menu-styles";
import { NameDialog } from "@/components/name-dialog";
import {
  PlaylistChoices,
  createPlaylist,
  usePlaylistChoices,
} from "@/features/collection/playlist-choices";
import { callApi } from "@/lib/api";

type Target = { id: string; name: string };

/** "1 morceau ajouté", "3 morceaux ajoutés". */
const done = (count: number, verb: string) =>
  count === 1 ? `1 morceau ${verb}` : `${count} morceaux ${verb}s`;

const barButton =
  "inline-flex h-9 flex-none items-center gap-1.5 rounded-full px-3 text-sm leading-5 font-medium text-text hover:bg-hover";

/** Floats above the player while tracks are picked: add them to a playlist and, on the listener's
 *  own playlist, move them to another or take them out. */
export function SelectionBar({
  trackIds,
  playlist,
  close,
}: {
  trackIds: string[];
  playlist?: Target;
  close: () => void;
}) {
  const router = useRouter();
  const choices = usePlaylistChoices();
  const [creating, setCreating] = useState<"add" | "move" | null>(null);
  const [removing, setRemoving] = useState(false);
  const count = trackIds.length;

  const finish = async (message: string) => {
    toast(message);
    close();
    await router.invalidate();
  };

  // Out of this playlist, once they are safe in the other one when moving.
  const takeOut = async (message: string) => {
    if (!playlist) return;
    const result = await callApi(`/playlists/${playlist.id}/tracks`, { trackIds }, "DELETE");
    if (!result.ok) return void toast(result.message);
    await finish(message);
  };

  const addTo = async (target: Target, move: boolean) => {
    const result = await callApi<{ added: number; name: string }>(
      `/playlists/${target.id}/tracks`,
      { trackIds },
    );
    if (!result.ok) return void toast(result.message);
    const { added, name } = result.data;
    if (move) return takeOut(`${done(count, "déplacé")} vers « ${name} »`);
    await finish(
      added === 0
        ? `Déjà dans « ${name} »`
        : added < count
          ? `${done(added, "ajouté")} à « ${name} », les autres y étaient déjà`
          : `${done(added, "ajouté")} à « ${name} »`,
    );
  };

  const create = async (name: string) => {
    const result = await createPlaylist(name, trackIds);
    if (!result.ok) return result.message;
    if (creating === "move")
      await takeOut(`${done(count, "déplacé")} vers « ${result.data.name} »`);
    else await finish(`${done(count, "ajouté")} à « ${result.data.name} »`);
    return null;
  };

  return (
    <section
      aria-label="Morceaux sélectionnés"
      data-selection-bar
      className="glass fixed bottom-[calc(16px+var(--player-space)+var(--nav-space))] left-1/2 z-40 flex max-w-[calc(100vw-16px)] -translate-x-1/2 items-center gap-1 rounded-full p-1.5 shadow-[0_16px_48px_rgb(0_0_0/0.35)] md:left-[calc(50%+144px)]"
    >
      <IconTip label="Annuler la sélection" onClick={close}>
        <XIcon size={18} aria-hidden="true" />
      </IconTip>
      {/* On the narrowest phones the ticked rows already say what the number counts. */}
      <span aria-live="polite" className="pr-1.5 text-sm leading-5 whitespace-nowrap text-text-2">
        {count}
        <span className="max-[359px]:sr-only"> {count === 1 ? "morceau" : "morceaux"}</span>
      </span>
      <Menu onOpenChange={choices.load}>
        <MenuTrigger className={barButton}>
          <PlusIcon size={16} aria-hidden="true" className="max-sm:hidden" />
          Ajouter
        </MenuTrigger>
        <MenuContent className={menuContent}>
          <PlaylistChoices
            playlists={choices.playlists}
            pick={(target) => void addTo(target, false)}
            create={() => setCreating("add")}
          />
        </MenuContent>
      </Menu>
      {playlist && (
        <>
          <Menu onOpenChange={choices.load}>
            <MenuTrigger className={barButton}>
              <ArrowBendUpRightIcon size={16} aria-hidden="true" className="max-sm:hidden" />
              Déplacer
            </MenuTrigger>
            <MenuContent className={menuContent}>
              <PlaylistChoices
                playlists={choices.playlists}
                except={playlist.id}
                pick={(target) => void addTo(target, true)}
                create={() => setCreating("move")}
              />
            </MenuContent>
          </Menu>
          <IconTip label="Retirer de cette playlist" onClick={() => setRemoving(true)}>
            <TrashIcon size={18} aria-hidden="true" />
          </IconTip>
          <ConfirmAction
            open={removing}
            onOpenChange={setRemoving}
            title={`Retirer ${trackCount(count)} de « ${playlist.name} » ?`}
            description={`${count === 1 ? "Il reste" : "Ils restent"} dans la bibliothèque et dans tes autres playlists.`}
            confirmLabel="Retirer"
            onConfirm={() => void takeOut(`${done(count, "retiré")} de « ${playlist.name} »`)}
          />
        </>
      )}
      <NameDialog
        open={creating !== null}
        onOpenChange={(open) => !open && setCreating(null)}
        title="Nouvelle playlist"
        saveLabel="Créer"
        save={create}
      />
    </section>
  );
}
