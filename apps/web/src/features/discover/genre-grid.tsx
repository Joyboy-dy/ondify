import { Link } from "@tanstack/react-router";
import { DISCOVER_GENRES } from "@ondify/shared";
import { CategoryArt, tileGrid, tileLabel, tileShape } from "@/features/listen/category-art";
import { toneAt } from "@/lib/generated-art";

/** The genres of Découvrir drawn like the category tiles: a tone each, drawn covers in a corner. */
export function GenreGrid() {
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
              covers={[
                { id: `${genre.id}-1`, cover: null },
                { id: `${genre.id}-2`, cover: null },
              ]}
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
