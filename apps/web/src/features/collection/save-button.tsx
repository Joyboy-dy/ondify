import { useState } from "react";
import { useRouter } from "@tanstack/react-router";
import {
  CheckCircleIcon,
  CheckIcon,
  MagnifyingGlassIcon,
  PlusCircleIcon,
  PlusIcon,
} from "@phosphor-icons/react/ssr";
import type { PlaylistChoice, TrackCard } from "@ondify/shared";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Input } from "@ui-sdk/react/input";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { toast } from "@ui-sdk/react/toast";
import { IconTip } from "@/components/icon-tip";
import { callApi } from "@/lib/api";
import { LikedCover } from "./liked-cover";
import { setLiked, useLiked } from "./likes";
import { NameDialog } from "@/components/name-dialog";

/** A row's action that waits for the pointer on a computer; it stays in view while focused. */
export const rowAction =
  "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:aria-expanded:opacity-100";

/** Past this many playlists, "Enregistrer dans" offers a search. */
const SEARCH_FROM = 8;

const choiceRow =
  "flex h-11 flex-none cursor-pointer items-center gap-3 rounded-lg px-2 text-sm leading-5 hover:bg-hover";

function Tick({
  checked,
  label,
  onChange,
}: {
  checked: boolean;
  label: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Checkbox
      checked={checked}
      aria-label={label}
      onCheckedChange={(next) => onChange(next === true)}
      className="ml-auto flex-none"
    >
      <CheckboxIndicator>
        <CheckIcon size={12} weight="bold" aria-hidden="true" />
      </CheckboxIndicator>
    </Checkbox>
  );
}

/**
 * Saving a track, as music apps now do: "+" puts it in the liked tracks at once; once saved, the
 * check opens "Enregistrer dans", where every playlist can take it or let it go, right away.
 * `quiet`: in a list row, "+" waits for the pointer on a computer and hides on a phone.
 */
export function SaveButton({
  track,
  size = 20,
  quiet = false,
  className = "",
}: {
  track: Pick<TrackCard, "id" | "title">;
  size?: number;
  quiet?: boolean;
  className?: string;
}) {
  const liked = useLiked(track.id);
  const router = useRouter();
  const [open, setOpen] = useState(false);
  const [choices, setChoices] = useState<PlaylistChoice[] | string | null>(null);
  const [query, setQuery] = useState("");
  const [creating, setCreating] = useState(false);

  // The likes count in the library and the playlists' pages follow each change.
  const refresh = () => void router.invalidate();

  const like = async (next: boolean, announce: boolean) => {
    const error = await setLiked(track.id, next);
    if (error) return void toast(error);
    if (announce) toast(next ? "Ajouté aux titres likés" : "Retiré des titres likés");
    refresh();
  };

  const load = () => {
    setChoices(null);
    void callApi<PlaylistChoice[]>(`/playlists/holding/${encodeURIComponent(track.id)}`).then(
      (result) => setChoices(result.ok ? result.data : result.message),
    );
  };

  const setHolds = (id: string, holds: boolean) =>
    setChoices((list) =>
      Array.isArray(list)
        ? list.map((choice) => (choice.id === id ? { ...choice, holds } : choice))
        : list,
    );

  // Shown at once, taken back if the server refuses.
  const keep = async (choice: PlaylistChoice, holds: boolean) => {
    setHolds(choice.id, holds);
    const path = `/playlists/${choice.id}/tracks`;
    const result = holds
      ? await callApi(path, { trackId: track.id })
      : await callApi(`${path}/${encodeURIComponent(track.id)}`, undefined, "DELETE");
    if (!result.ok) {
      setHolds(choice.id, !holds);
      return void toast(result.message);
    }
    refresh();
  };

  const create = async (name: string) => {
    const result = await callApi<{ id: string; name: string }>("/playlists", {
      name,
      trackId: track.id,
    });
    if (!result.ok) return result.message;
    toast(`Ajouté à « ${result.data.name} »`);
    load();
    refresh();
    return null;
  };

  const list = Array.isArray(choices) ? choices : [];
  const shown = query.trim()
    ? list.filter((choice) =>
        choice.name.toLocaleLowerCase("fr").includes(query.trim().toLocaleLowerCase("fr")),
      )
    : list;

  return (
    <>
      <Popover
        open={open}
        onOpenChange={(next) => {
          // Not saved yet: the press saves it, nothing to choose.
          if (next && !liked) return void like(true, true);
          if (next) load();
          else setQuery("");
          setOpen(next);
        }}
      >
        <IconTip
          label={liked ? "Enregistrer dans une playlist" : "Ajouter aux titres likés"}
          render={<PopoverTrigger />}
          className={`grid size-9 flex-none place-items-center rounded-full ${liked ? "text-accent-text hover:brightness-110" : `text-text-2 hover:text-text ${quiet ? `max-md:hidden ${rowAction}` : ""}`} ${className}`}
        >
          {liked ? (
            <CheckCircleIcon size={size} weight="fill" aria-hidden="true" />
          ) : (
            <PlusCircleIcon size={size} aria-hidden="true" />
          )}
        </IconTip>
        <PopoverContent
          align="start"
          sideOffset={8}
          className="glass z-50 flex max-h-[min(440px,var(--available-height))] w-[min(300px,calc(100vw-24px))] flex-col gap-2 rounded-xl p-2 shadow-[0_16px_48px_rgb(0_0_0/0.35)]"
        >
          <PopoverTitle className="m-0 px-2 pt-1 text-sm leading-5 font-medium">
            Enregistrer dans
          </PopoverTitle>
          {list.length > SEARCH_FROM && (
            <div className="mx-1 flex h-9 flex-none items-center gap-2 rounded-lg border border-line bg-hover px-2.5 text-muted focus-within:outline-2 focus-within:outline-[var(--focus)]">
              <MagnifyingGlassIcon size={16} aria-hidden="true" className="flex-none" />
              <Input
                type="search"
                aria-label="Chercher une playlist"
                placeholder="Chercher une playlist"
                value={query}
                onValueChange={(value: string) => setQuery(value)}
                className="search-input min-w-0 flex-1 bg-transparent text-sm leading-5 text-text outline-none placeholder:text-muted"
              />
            </div>
          )}
          <div className="fade-y flex min-h-0 flex-col overflow-y-auto">
            <label className={choiceRow}>
              <LikedCover size={14} className="size-8 flex-none rounded-md" />
              <span className="truncate">Titres likés</span>
              <Tick
                checked={liked}
                label="Titres likés"
                onChange={(next) => void like(next, false)}
              />
            </label>
            {choices === null && (
              <p className="m-0 px-2 py-2 text-sm leading-5 text-muted">Chargement…</p>
            )}
            {typeof choices === "string" && (
              <p className="m-0 px-2 py-2 text-sm leading-5 text-muted">{choices}</p>
            )}
            {shown.map((choice) => (
              <label key={choice.id} className={choiceRow}>
                <span className="truncate">{choice.name}</span>
                <Tick
                  checked={choice.holds}
                  label={choice.name}
                  onChange={(next) => void keep(choice, next)}
                />
              </label>
            ))}
            {query.trim() && shown.length === 0 && (
              <p className="m-0 px-2 py-2 text-sm leading-5 text-muted">
                Aucune playlist ne porte ce nom.
              </p>
            )}
          </div>
          <div className="flex-none border-t border-line pt-2">
            <button
              type="button"
              onClick={() => setCreating(true)}
              className="flex h-10 w-full items-center gap-3 rounded-lg px-2 text-sm leading-5 font-medium text-text-2 hover:bg-hover hover:text-text"
            >
              <PlusIcon size={16} aria-hidden="true" />
              Nouvelle playlist
            </button>
          </div>
        </PopoverContent>
      </Popover>
      <NameDialog
        open={creating}
        onOpenChange={setCreating}
        title="Nouvelle playlist"
        saveLabel="Créer et ajouter"
        save={create}
      />
    </>
  );
}
