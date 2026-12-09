import { useState } from "react";
import { Link } from "@tanstack/react-router";
import type { Shelf } from "@ondify/shared";
import { Toggle, ToggleGroup } from "@ui-sdk/react/toggle";
import { Artwork } from "@/components/artwork";
import { CategoryCover, categoryName } from "./category-art";
import { trackCount } from "./track-list";

const FILTERS = [
  { value: "all", label: "Tout" },
  { value: "categories", label: "Catégories" },
  { value: "artists", label: "Artistes" },
] as const;
type Filter = (typeof FILTERS)[number]["value"];

const row =
  "flex items-center gap-3 rounded-[10px] px-2 py-1.5 text-text no-underline hover:bg-hover aria-[current=page]:bg-selected";

/** The categories and artists that hold something to play: the sidebar, or a page on phones. */
export function ShelfList({ shelf, heading }: { shelf: Shelf; heading: "h1" | "h2" }) {
  const [filter, setFilter] = useState<Filter>("all");
  const Heading = heading;
  const empty = shelf.categories.length === 0 && shelf.artists.length === 0;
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
        {!empty && (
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
        )}
      </div>
      {empty ? (
        <p className="m-0 px-2 text-sm leading-5 text-muted">
          Les catégories et les artistes apparaîtront ici avec les premiers morceaux.
        </p>
      ) : (
        <ul className="m-0 flex min-h-0 list-none flex-col gap-0.5 overflow-y-auto p-0">
          {filter !== "artists" &&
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
          {filter !== "categories" &&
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
      )}
    </section>
  );
}
