import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import { MusicNotesSimpleIcon } from "@phosphor-icons/react/ssr";
import type { CoverRef, GenreTile, ImageView, ShelfCategory } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { toneFor } from "@/lib/generated-art";

export const categoryName = (category: { isAi: boolean; name: string }) =>
  category.isAi ? "Catégorie IA" : category.name;

/** The cover chosen in the admin stands alone; without one, the tracks' covers. */
const shownCovers = (id: string, chosen: ImageView | null, covers: CoverRef[]): CoverRef[] =>
  chosen ? [{ id, cover: chosen }] : covers;

/** What has no picture of its own (an empty playlist, tracks without covers): its tone, or the
 *  one chosen, lit across, with a note. Decorative. */
export function ToneCover({
  seed,
  tone,
  className,
}: {
  seed: string;
  tone?: string;
  className: string;
}) {
  return (
    <span
      aria-hidden="true"
      style={{ "--tone": tone ?? toneFor(seed) } as CSSProperties}
      className={`tone-gradient grid place-items-center rounded-xl text-text/85 ${className}`}
    >
      <MusicNotesSimpleIcon className="size-[36%]" />
    </span>
  );
}

/**
 * A playlist's or a category's square picture: the one chosen in the admin, else as music apps
 * draw a playlist, four covers in a mosaic once it holds four different ones, else its latest
 * cover, else its tone. Drawn waves stand for one track, never for a collection. Decorative.
 */
export function CategoryCover({
  id,
  cover = null,
  covers,
  className,
}: {
  id: string;
  cover?: ImageView | null;
  covers: CoverRef[];
  className: string;
}) {
  if (cover) return <Artwork image={cover} kind="cover" seed={id} className={className} />;
  // Tracks of one album share a cover: a mosaic of the same picture says nothing.
  const distinct = covers.filter(
    (item, index) =>
      item.cover && covers.findIndex((other) => other.cover?.url === item.cover?.url) === index,
  );
  if (distinct.length >= 4) {
    return (
      <div
        aria-hidden="true"
        className={`grid grid-cols-2 grid-rows-2 overflow-hidden ${className}`}
      >
        {distinct.slice(0, 4).map((item) => (
          <Artwork
            key={item.id}
            image={item.cover}
            kind="cover"
            seed={item.id}
            className="size-full min-h-0 !rounded-none"
          />
        ))}
      </div>
    );
  }
  const [first] = distinct;
  if (!first) return <ToneCover seed={id} className={className} />;
  return <Artwork image={first.cover} kind="cover" seed={first.id} className={className} />;
}

/**
 * A wide tile for a category or a genre, so nothing has to be imported: its tone and two covers
 * tilted in its corner, as music apps draw their browse tiles. Decorative.
 */
export function CategoryArt({
  id,
  covers,
  className,
  tone,
  children,
}: {
  id: string;
  covers: CoverRef[];
  className: string;
  tone?: string;
  children?: React.ReactNode;
}) {
  const [front, back] = covers;
  return (
    <div
      aria-hidden={children ? undefined : "true"}
      style={{ "--tone": tone ?? toneFor(id) } as CSSProperties}
      className={`relative overflow-hidden bg-[var(--tone)] ${className}`}
    >
      {children}
      {back ? (
        <Artwork
          image={back.cover}
          kind="cover"
          seed={back.id}
          className="absolute right-[-18%] bottom-[4%] w-[38%] rotate-[25deg] !rounded-md opacity-80"
        />
      ) : null}
      {front ? (
        <Artwork
          image={front.cover}
          kind="cover"
          seed={front.id}
          className="absolute right-[-6%] bottom-[-14%] w-[42%] rotate-[25deg] !rounded-md shadow-[0_8px_24px_rgb(0_0_0/0.35)] transition-transform duration-300 group-hover:rotate-[18deg]"
        />
      ) : null}
    </div>
  );
}

/** Category and genre tiles share one shape: two across on a phone, four on a computer. A
 *  minimum height keeps a two-line name inside the tile on a narrow column; the set width stops
 *  that minimum from widening the tile to keep its ratio. */
export const tileGrid = "m-0 grid list-none grid-cols-2 gap-3 p-0 lg:grid-cols-4 lg:gap-4";
export const tileShape = "aspect-[5/2] min-h-20 w-full rounded-xl";
/** Two lines at most: a longer name ends in an ellipsis instead of running under the tile's edge. */
export const tileLabel =
  "relative z-10 m-3 line-clamp-2 text-base leading-6 font-medium text-text [overflow-wrap:break-word] [text-shadow:0_1px_3px_rgb(0_0_0/0.4)] xl:m-4 xl:text-lg";

/** The tiles that open each category: its name on its tone, the covers in the corner. */
export function CategoryGrid({ categories }: { categories: ShelfCategory[] }) {
  return (
    <ul className={tileGrid}>
      {categories.map((category) => (
        <li key={category.id}>
          <Link
            to="/categories/$id"
            params={{ id: category.id }}
            className="group block rounded-xl no-underline"
          >
            <CategoryArt
              id={category.id}
              covers={shownCovers(category.id, category.cover, category.covers)}
              className={tileShape}
            >
              <span className={tileLabel}>{categoryName(category)}</span>
            </CategoryArt>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The genre tiles, drawn like the categories: its cover, or its latest track's, in the corner. */
export function GenreGrid({ genres }: { genres: GenreTile[] }) {
  return (
    <ul className={tileGrid}>
      {genres.map((genre) => (
        <li key={genre.id}>
          <Link
            to="/genres/$id"
            params={{ id: genre.id }}
            className="group block rounded-xl no-underline"
          >
            <CategoryArt
              id={genre.id}
              covers={genre.cover.cover ? [genre.cover] : []}
              className={tileShape}
            >
              <span className={tileLabel}>{genre.name}</span>
            </CategoryArt>
          </Link>
        </li>
      ))}
    </ul>
  );
}
