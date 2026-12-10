import { useState, type ReactNode } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { ArrowRightIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { trackCount, type LibraryItem, type LibraryType, type Shelf } from "@ondify/shared";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Artwork } from "@/components/artwork";
import { Marquee } from "@/components/marquee";
import { IconTip } from "@/components/icon-tip";
import { LikedCover } from "@/features/collection/liked-cover";
import { PlaylistCover } from "@/features/collection/playlist-cover";
import { NameDialog } from "@/components/name-dialog";
import { createPlaylist } from "@/features/collection/playlist-choices";
import { CategoryCover, categoryName } from "./category-art";

export const LIBRARY_TABS = [
  { value: "all", label: "Tout" },
  { value: "playlists", label: "Playlists" },
  { value: "categories", label: "Catégories" },
  { value: "artists", label: "Artistes" },
] as const;
type Filter = (typeof LIBRARY_TABS)[number]["value"];

export const shelfRow =
  "flex items-center gap-3 rounded-[10px] px-2 py-1.5 text-text no-underline hover:bg-hover aria-[current=page]:bg-selected";

/** The underlined tabs above a library list. */
export const libraryTab =
  "flex-none p-0 text-sm leading-5 whitespace-nowrap text-muted no-underline underline-offset-[6px] hover:text-text data-pressed:font-medium data-pressed:text-text data-pressed:underline aria-[current=page]:font-medium aria-[current=page]:text-text aria-[current=page]:underline";

function RowText({ title, detail }: { title: string; detail: string }) {
  return (
    <span className="flex min-w-0 flex-col">
      <Marquee text={title} className="text-sm leading-5 font-medium" />
      <Marquee text={detail} className="text-xs leading-4 text-muted" />
    </span>
  );
}

export function LikedRow({ count }: { count: number }) {
  return (
    <Link to="/titres-likes" className={shelfRow}>
      <LikedCover size={18} className="size-11 flex-none rounded-md" />
      <RowText title="Titres likés" detail={`Playlist · ${trackCount(count)}`} />
    </Link>
  );
}

/** A playlist, a category or an artist, as the library lists them. */
export function ShelfRow({ item }: { item: LibraryItem }) {
  if (item.kind === "playlist") {
    return (
      <Link to="/playlists/$id" params={{ id: item.id }} className={shelfRow}>
        <PlaylistCover
          playlist={item}
          covers={item.covers}
          className="size-11 flex-none !rounded-md"
        />
        <RowText
          title={item.name}
          detail={`Playlist · ${item.owner ?? trackCount(item.trackCount)}`}
        />
      </Link>
    );
  }
  if (item.kind === "category") {
    return (
      <Link to="/categories/$id" params={{ id: item.id }} className={shelfRow}>
        <CategoryCover
          id={item.id}
          cover={item.cover}
          covers={item.covers}
          className="size-11 flex-none !rounded-md"
        />
        <RowText title={categoryName(item)} detail={`Catégorie · ${trackCount(item.trackCount)}`} />
      </Link>
    );
  }
  return (
    <Link to="/artistes/$id" params={{ id: item.id }} className={shelfRow}>
      <Artwork image={item.photo} kind="photo" seed={item.id} className="size-11 flex-none" />
      <RowText title={item.name} detail={`Artiste · ${trackCount(item.trackCount)}`} />
    </Link>
  );
}

/** The shelf as one list of rows, each kind tagged. */
export const shelfItems = (shelf: Shelf, type: LibraryType): LibraryItem[] =>
  type === "playlists"
    ? shelf.playlists.map((row) => ({ kind: "playlist" as const, ...row }))
    : type === "categories"
      ? shelf.categories.map((row) => ({ kind: "category" as const, ...row }))
      : shelf.artists.map((row) => ({ kind: "artist" as const, ...row }));

/** "Nouvelle playlist": names it in a dialog, then opens it. */
export function NewPlaylist({ children }: { children: (open: () => void) => ReactNode }) {
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const router = useRouter();
  const create = async (name: string) => {
    const result = await createPlaylist(name);
    if (!result.ok) return result.message;
    await navigate({ to: "/playlists/$id", params: { id: result.data.id } });
    await router.invalidate();
    return null;
  };
  return (
    <>
      {children(() => setCreating(true))}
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

const TYPES: LibraryType[] = ["playlists", "categories", "artists"];

/**
 * The sidebar's library: liked tracks and playlists, then the categories and artists that hold
 * something to play. It shows the first of each kind; "Tout afficher" opens the whole library.
 */
export function ShelfList({ shelf }: { shelf: Shelf }) {
  const [filter, setFilter] = useState<Filter>("all");
  const types = filter === "all" ? TYPES : [filter];
  const cut = types.some((type) => shelf.totals[type] > shelfItems(shelf, type).length);
  const empty = shelf.categories.length === 0 && shelf.artists.length === 0;
  return (
    <section aria-labelledby="shelf-title" className="flex min-h-0 flex-1 flex-col gap-2">
      <div className="flex items-center gap-2 px-2">
        <h2 id="shelf-title" className="m-0 mr-auto text-sm leading-5 font-medium text-muted">
          Bibliothèque
        </h2>
        <NewPlaylist>
          {(open) => (
            <IconTip
              label="Nouvelle playlist"
              onClick={open}
              className="-my-2 grid size-8 place-items-center rounded-full text-text-2 hover:bg-hover hover:text-text"
            >
              <PlusIcon size={18} aria-hidden="true" />
            </IconTip>
          )}
        </NewPlaylist>
      </div>
      {/* Never squeezed by the list below: the tabs keep their height and only slide sideways. */}
      <div className="rail fade-x flex-none px-2">
        <ToggleGroup
          value={[filter]}
          onValueChange={(value: Filter[]) => value[0] && setFilter(value[0])}
          deselectable={false}
          aria-label="Afficher"
          className="flex w-max gap-2.5 pt-1 pb-2.5"
        >
          {LIBRARY_TABS.map(({ value, label }) => (
            <Toggle key={value} value={value} className={libraryTab}>
              {label}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
      <ul className="fade-y m-0 flex min-h-0 list-none flex-col gap-0.5 overflow-y-auto p-0">
        {types.includes("playlists") && (
          <li>
            <LikedRow count={shelf.likedCount} />
          </li>
        )}
        {types.flatMap((type) =>
          shelfItems(shelf, type).map((item) => (
            <li key={item.id}>
              <ShelfRow item={item} />
            </li>
          )),
        )}
        {cut && (
          <li>
            <Link
              to="/bibliotheque"
              search={filter === "all" ? {} : { type: filter }}
              className={`${shelfRow} h-14 text-sm font-medium text-text-2 hover:text-text`}
            >
              <span className="grid size-11 flex-none place-items-center">
                <ArrowRightIcon size={18} aria-hidden="true" />
              </span>
              Tout afficher
            </Link>
          </li>
        )}
      </ul>
      {empty && filter !== "playlists" ? (
        <p className="m-0 px-2 text-sm leading-5 text-muted">
          Les catégories et les artistes apparaîtront ici avec les premiers morceaux.
        </p>
      ) : null}
    </section>
  );
}
