import { Await, Link } from "@tanstack/react-router";
import { DISCOVER_GENRES, type GenreCovers } from "@ondify/shared";
import { CategoryArt, tileGrid, tileLabel, tileShape } from "@/features/listen/category-art";
import { toneAt } from "@/lib/generated-art";

/** The genres of Découvrir drawn like the category tiles: a tone each, and in the corner the
 *  covers of two tracks heard this week in that genre. */
export function GenreGrid({ covers = {} }: { covers?: GenreCovers }) {
  return (
    <ul className={tileGrid}>
      {DISCOVER_GENRES.map((genre, index) => (
        <li key={genre.id}>
          <Link
            to="/decouvrir"
            search={{ genre: genre.id }}
            className="group block rounded-xl no-underline"
          >
            <CategoryArt
              id={genre.id}
              tone={toneAt(index)}
              covers={covers[genre.id] ?? []}
              className={tileShape}
            >
              <span className={tileLabel}>{genre.label}</span>
            </CategoryArt>
          </Link>
        </li>
      ))}
    </ul>
  );
}

/** The tiles at once, their covers when the platform answers. */
export function GenreGridLater({ covers }: { covers: Promise<GenreCovers> }) {
  return (
    <Await promise={covers} fallback={<GenreGrid />}>
      {(found) => <GenreGrid covers={found} />}
    </Await>
  );
}
