import { useMemo } from "react";
import { useLocation } from "@tanstack/react-router";
import type { CoverRef, Shelf } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { SearchField } from "./search-field";

const TILES = 18;

/** The library's own pictures, repeated to fill the wall: covers first, then artists. */
function wallOf(shelf: Shelf): CoverRef[] {
  const pictures = [
    ...shelf.categories.flatMap((category) =>
      category.cover ? [{ id: category.id, cover: category.cover }] : category.covers,
    ),
    ...shelf.artists.map((artist) => ({ id: artist.id, cover: artist.photo })),
  ];
  const seen = new Set<string>();
  const distinct = pictures.filter((item) => {
    const key = item.cover?.url ?? item.id;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
  // An empty library still gets a wall: drawn waves, one per tile.
  const source = distinct.length ? distinct : [{ id: "ondify", cover: null }];
  return Array.from({ length: TILES }, (_, index) => {
    const item = source[index % source.length];
    return { id: `${item.id}-${index}`, cover: item.cover };
  });
}

/**
 * The top of the search page, kept above the results so the field stays put while they change.
 * Before anything is typed it opens wide on a wall of the library's covers.
 */
export function SearchHero({ shelf }: { shelf: Shelf }) {
  const typed = useLocation({
    select: (location) => typeof location.search.q === "string" && !!location.search.q.trim(),
  });
  const wall = useMemo(() => wallOf(shelf), [shelf]);
  return (
    <section
      aria-label="Recherche"
      data-open={!typed || undefined}
      className="relative isolate flex flex-col gap-6 data-open:min-h-[280px] data-open:items-center data-open:justify-center data-open:overflow-hidden data-open:rounded-2xl data-open:px-5 data-open:py-12 md:data-open:min-h-[360px]"
    >
      {!typed && (
        <div aria-hidden="true" className="absolute inset-0 -z-10">
          <div className="absolute -inset-10 grid -rotate-6 grid-cols-4 gap-3 opacity-70 blur-[2px] md:grid-cols-6">
            {wall.map((item) => (
              <Artwork
                key={item.id}
                image={item.cover}
                kind="cover"
                seed={item.id}
                className="aspect-square w-full"
              />
            ))}
          </div>
          {/* Darker in the middle, where the title and the field sit. */}
          <div className="absolute inset-0 bg-[radial-gradient(ellipse_at_center,rgb(18_18_18/0.92)_0%,rgb(18_18_18/0.7)_55%,rgb(18_18_18/0.45)_100%)]" />
        </div>
      )}
      {/* With results, the page's title says what was searched. */}
      {!typed && (
        <h1 className="m-0 text-center text-[28px] leading-9 font-medium md:text-[36px] md:leading-[44px]">
          Que veux-tu écouter ?
        </h1>
      )}
      <SearchField />
    </section>
  );
}
