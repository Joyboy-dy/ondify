import { useState } from "react";
import { Link, useNavigate, useRouter } from "@tanstack/react-router";
import { PlusIcon } from "@phosphor-icons/react/ssr";
import type { Shelf } from "@ondify/shared";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Artwork } from "@/components/artwork";
import { LikedCover } from "@/features/collection/liked-cover";
import { PlaylistDialog } from "@/features/collection/playlist-dialog";
import { callApi } from "@/lib/api";
import { CategoryCover, categoryName } from "./category-art";
import { trackCount } from "./track-list";

const FILTERS = [
  { value: "all", label: "Tout" },
  { value: "playlists", label: "Playlists" },
  { value: "categories", label: "Catégories" },
  { value: "artists", label: "Artistes" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const row =
  "flex items-center gap-3 rounded-[10px] px-2 py-1.5 text-text no-underline hover:bg-hover aria-[current=page]:bg-selected";

/** The listener's liked tracks and playlists, then the categories and artists that hold
 *  something to play: the sidebar, or a page on phones. */
export function ShelfList({ shelf, heading }: { shelf: Shelf; heading: "h1" | "h2" }) {
  const [filter, setFilter] = useState<Filter>("all");
  const [creating, setCreating] = useState(false);
  const navigate = useNavigate();
  const router = useRouter();
  const Heading = heading;
  const empty = shelf.categories.length === 0 && shelf.artists.length === 0;
  const create = async (name: string) => {
    const result = await callApi<{ id: string }>("/playlists", { name });
    if (!result.ok) return result.message;
    await navigate({ to: "/playlists/$id", params: { id: result.data.id } });
    await router.invalidate();
    return null;
  };
  return (
    // As a page, the rows' hover box reaches into the margin so the text lines up with other pages.
    <section
      aria-labelledby="shelf-title"
      className={`flex min-h-0 flex-1 flex-col gap-3 ${heading === "h1" ? "-mx-2" : ""}`}
    >
      <div className="flex flex-wrap items-center gap-x-4 gap-y-2 px-2">
        <Heading
          id="shelf-title"
          className={
            heading === "h1"
              ? "m-0 mr-auto text-[28px] leading-[34px] font-medium"
              : "m-0 mr-auto text-sm leading-5 font-medium text-muted"
          }
        >
          Bibliothèque
        </Heading>
        <button
          type="button"
          aria-label="Nouvelle playlist"
          title="Nouvelle playlist"
          onClick={() => setCreating(true)}
          className="-my-2 grid size-9 place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text"
        >
          <PlusIcon size={18} aria-hidden="true" />
        </button>
        <ToggleGroup
          value={[filter]}
          onValueChange={(value: Filter[]) => value[0] && setFilter(value[0])}
          deselectable={false}
          aria-label="Afficher"
          className="flex gap-4"
        >
          {FILTERS.map(({ value, label }) => (
            <Toggle
              key={value}
              value={value}
              className="p-0 text-sm leading-5 text-muted underline-offset-[6px] hover:text-text data-pressed:font-medium data-pressed:text-text data-pressed:underline"
            >
              {label}
            </Toggle>
          ))}
        </ToggleGroup>
      </div>
      <ul className="m-0 flex min-h-0 list-none flex-col gap-0.5 overflow-y-auto p-0">
        {(filter === "all" || filter === "playlists") && (
          <>
            <li>
              <Link to="/titres-likes" className={row}>
                <LikedCover size={18} className="size-11 flex-none rounded-md" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">Titres likés</span>
                  <span className="text-xs leading-4 text-muted">
                    Playlist · {trackCount(shelf.likedCount)}
                  </span>
                </span>
              </Link>
            </li>
            {shelf.playlists.map((playlist) => (
              <li key={playlist.id}>
                <Link to="/playlists/$id" params={{ id: playlist.id }} className={row}>
                  <CategoryCover
                    id={playlist.id}
                    covers={playlist.covers}
                    className="size-11 flex-none !rounded-md"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm leading-5 font-medium">{playlist.name}</span>
                    <span className="text-xs leading-4 text-muted">
                      Playlist · {trackCount(playlist.trackCount)}
                    </span>
                  </span>
                </Link>
              </li>
            ))}
          </>
        )}
        {(filter === "all" || filter === "categories") &&
          shelf.categories.map((category) => (
            <li key={category.id}>
              <Link to="/categories/$id" params={{ id: category.id }} className={row}>
                <CategoryCover
                  id={category.id}
                  cover={category.cover}
                  covers={category.covers}
                  className="size-11 flex-none !rounded-md"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">
                    {categoryName(category)}
                  </span>
                  <span className="text-xs leading-4 text-muted">
                    Catégorie · {trackCount(category.trackCount)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
        {(filter === "all" || filter === "artists") &&
          shelf.artists.map((artist) => (
            <li key={artist.id}>
              <Link to="/artistes/$id" params={{ id: artist.id }} className={row}>
                <Artwork
                  image={artist.photo}
                  kind="photo"
                  seed={artist.id}
                  className="size-11 flex-none"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">{artist.name}</span>
                  <span className="text-xs leading-4 text-muted">
                    Artiste · {trackCount(artist.trackCount)}
                  </span>
                </span>
              </Link>
            </li>
          ))}
      </ul>
      {empty && filter !== "playlists" ? (
        <p className="m-0 px-2 text-sm leading-5 text-muted">
          Les catégories et les artistes apparaîtront ici avec les premiers morceaux.
        </p>
      ) : null}
      <PlaylistDialog
        open={creating}
        onOpenChange={setCreating}
        title="Nouvelle playlist"
        saveLabel="Créer"
        save={create}
      />
    </section>
  );
}
