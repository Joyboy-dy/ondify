import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import {
  ArrowDownIcon,
  ArrowUpIcon,
  ImageIcon,
  MusicNotesIcon,
  PencilSimpleIcon,
  PlusIcon,
  TrashIcon,
} from "@phosphor-icons/react/ssr";
import { toast } from "@ui-sdk/react/toast";
import { searchFold, type ImageView } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTip, iconButton } from "@/components/icon-tip";
import { ListSearch, Pager } from "@/components/list-tools";
import { NameDialog } from "@/components/name-dialog";
import { primaryAction } from "@/components/primary-button";
import { ImagePicker } from "@/features/admin/image-picker";
import { callApi } from "@/lib/api";

export type Tile = {
  id: string;
  name: string;
  trackCount: number;
  cover: ImageView | null;
  /** Why the name is fixed (the AI category), or nothing. */
  locked?: string;
};

/** What differs between Admin · Catégories and Admin · Genres. */
export type TileTexts = {
  title: string;
  intro: string;
  /** The primary button and the title of its dialog, like "Nouvelle catégorie". */
  newLabel: string;
  renameTitle: string;
  empty: string;
  listLabel: string;
  searchLabel: string;
  deleteTitle: (name: string) => string;
  deleteDescription: string;
};

const PAGE_SIZE = 50;
const NAME_MAX = 40;

const count = (n: number) => (n === 0 ? "Aucun morceau" : n === 1 ? "1 morceau" : `${n} morceaux`);

/** What a dialog of the page is open for. */
type Open =
  { what: "new" } | { what: "rename" | "delete"; tile: Tile } | { what: null; tile?: Tile };

/**
 * The list of categories or genres: one button adds, each row renames, deletes, picks a cover
 * and, for genres, moves in the order of the tiles. `kind` is the API path under /admin.
 * shortcut: the whole list comes from the API and is searched and cut into pages here, fine for
 * a few thousand names; ask the API for one page at a time past that.
 */
export function TileManager({
  kind,
  tiles,
  texts,
  ordered = false,
}: {
  kind: "categories" | "genres";
  tiles: Tile[];
  texts: TileTexts;
  ordered?: boolean;
}) {
  const router = useRouter();
  const [open, setOpen] = useState<Open>({ what: null });
  const [query, setQuery] = useState("");
  const [page, setPage] = useState(1);
  const refresh = () => void router.invalidate();

  const wanted = searchFold(query);
  const found = wanted ? tiles.filter((tile) => searchFold(tile.name).includes(wanted)) : tiles;
  const last = Math.max(1, Math.ceil(found.length / PAGE_SIZE));
  const current = Math.min(page, last);
  const shown = found.slice((current - 1) * PAGE_SIZE, current * PAGE_SIZE);
  // The arrows move a tile in the whole order, so they show only on the unfiltered list.
  const indexOf = (tile: Tile) => tiles.indexOf(tile);

  const act = async (path: string, body?: unknown, method?: "POST" | "DELETE") => {
    const result = await callApi(path, body, method);
    if (!result.ok) toast(result.message);
    await router.invalidate();
    return result.ok;
  };

  const create = async (name: string) => {
    const result = await callApi(`/admin/${kind}`, { name });
    if (!result.ok) return result.message;
    await router.invalidate();
    toast(`« ${name} » ajouté${kind === "categories" ? "e" : ""}`);
    return null;
  };

  const rename = async (tile: Tile, name: string) => {
    const result = await callApi(`/admin/${kind}/${tile.id}`, { name }, "PATCH");
    if (!result.ok) return result.message;
    await router.invalidate();
    return null;
  };

  const closeDialog = (next: boolean) =>
    !next && setOpen((prev) => ({ what: null, tile: "tile" in prev ? prev.tile : undefined }));
  const target = "tile" in open ? open.tile : undefined;

  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">{texts.title}</h1>
          <button type="button" onClick={() => setOpen({ what: "new" })} className={primaryAction}>
            <PlusIcon size={18} aria-hidden="true" />
            {texts.newLabel}
          </button>
        </div>
        <p className="m-0 max-w-[640px] text-sm leading-5 text-muted">{texts.intro}</p>
      </div>

      {tiles.length > 8 ? (
        <ListSearch
          value={query}
          label={texts.searchLabel}
          placeholder="Un nom"
          onSearch={(text) => {
            setQuery(text);
            setPage(1);
          }}
        />
      ) : null}

      <section aria-label={texts.listLabel} className="flex flex-col gap-2">
        {tiles.length === 0 ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">{texts.empty}</p>
        ) : wanted && found.length === 0 ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">
            Aucun nom ne correspond à « {query} ».
          </p>
        ) : null}
        <ul className="m-0 flex list-none flex-col p-0">
          {shown.map((tile) => {
            const index = indexOf(tile);
            return (
              <li
                key={tile.id}
                className="flex min-h-16 items-center gap-3 rounded-[10px] px-3 py-2 hover:bg-hover md:gap-4"
              >
                <Artwork
                  image={tile.cover}
                  kind="cover"
                  seed={tile.id}
                  className="size-12 flex-none !rounded-md"
                />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">{tile.name}</span>
                  <span className="truncate text-xs leading-4 text-muted">
                    {count(tile.trackCount)}
                    {tile.locked ? ` · ${tile.locked}` : ""}
                  </span>
                </span>
                <span className="flex flex-none items-center">
                  {tile.trackCount > 0 ? (
                    <IconTip
                      label="Voir les morceaux"
                      render={
                        <Link
                          to="/admin/bibliotheque"
                          search={kind === "genres" ? { genre: tile.id } : { categorie: tile.id }}
                        />
                      }
                    >
                      <MusicNotesIcon size={20} aria-hidden="true" />
                    </IconTip>
                  ) : (
                    <span aria-hidden="true" className="size-9" />
                  )}
                  <ImagePicker
                    label="Changer l'image"
                    icon={<ImageIcon size={20} aria-hidden="true" />}
                    triggerClassName={iconButton}
                    title={`Image de ${tile.name}`}
                    description="Des images trouvées sur Deezer pour ce nom, ou la tienne. Sans image, la tuile montre les pochettes de ses morceaux."
                    fields={[{ name: "name", label: "Nom", value: tile.name }]}
                    path={`/admin/${kind}/${tile.id}/cover`}
                    removable={
                      tile.cover
                        ? { label: "Revenir aux pochettes", onRemoved: refresh }
                        : undefined
                    }
                    onChanged={refresh}
                  />
                  {/* Empty slots keep each action in the same column on every row. */}
                  {tile.locked ? (
                    <span aria-hidden="true" className="w-[72px]" />
                  ) : (
                    <>
                      <IconTip label="Renommer" onClick={() => setOpen({ what: "rename", tile })}>
                        <PencilSimpleIcon size={20} aria-hidden="true" />
                      </IconTip>
                      <IconTip
                        label="Supprimer"
                        onClick={() => setOpen({ what: "delete", tile })}
                        className={`${iconButton} hover:!text-danger`}
                      >
                        <TrashIcon size={20} aria-hidden="true" />
                      </IconTip>
                    </>
                  )}
                  {ordered && !wanted ? (
                    <>
                      <IconTip
                        label="Monter"
                        aria-disabled={index === 0 || undefined}
                        onClick={() =>
                          index > 0 &&
                          void act(`/admin/${kind}/${tile.id}/move`, { direction: "up" })
                        }
                      >
                        <ArrowUpIcon size={18} aria-hidden="true" />
                      </IconTip>
                      <IconTip
                        label="Descendre"
                        aria-disabled={index === tiles.length - 1 || undefined}
                        onClick={() =>
                          index < tiles.length - 1 &&
                          void act(`/admin/${kind}/${tile.id}/move`, { direction: "down" })
                        }
                      >
                        <ArrowDownIcon size={18} aria-hidden="true" />
                      </IconTip>
                    </>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
        <Pager
          page={current}
          total={found.length}
          pageSize={PAGE_SIZE}
          label={`Pages de la liste : ${texts.title.toLowerCase()}`}
          onPage={(next) => {
            setPage(next);
            window.scrollTo({ top: 0 });
          }}
        />
      </section>

      <NameDialog
        open={open.what === "new"}
        onOpenChange={closeDialog}
        title={texts.newLabel}
        saveLabel="Ajouter"
        maxLength={NAME_MAX}
        save={create}
      />
      {/* Keyed by the tile, so the field starts from its current name. */}
      <NameDialog
        key={target?.id ?? "none"}
        open={open.what === "rename"}
        onOpenChange={closeDialog}
        title={texts.renameTitle}
        name={target?.name ?? ""}
        saveLabel="Enregistrer"
        maxLength={NAME_MAX}
        save={(name) => (target ? rename(target, name) : Promise.resolve(null))}
      />
      <ConfirmAction
        open={open.what === "delete"}
        onOpenChange={closeDialog}
        title={texts.deleteTitle(target?.name ?? "")}
        description={texts.deleteDescription}
        confirmLabel="Supprimer"
        onConfirm={() => target && void act(`/admin/${kind}/${target.id}`, undefined, "DELETE")}
      />
    </>
  );
}
