import type { CSSProperties } from "react";
import { Link } from "@tanstack/react-router";
import type { ShelfCategory } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { toneFor } from "@/lib/generated-art";

export const categoryName = (category: { isAi: boolean; name: string }) =>
  category.isAi ? "Catégorie IA" : category.name;

type Covers = ShelfCategory["covers"];

/**
 * A category's picture, made from what it holds, so nothing has to be imported: its own tone and
 * its latest covers tilted in a corner, as music apps draw their categories. Decorative.
 */
export function CategoryArt({
  id,
  covers,
  className,
  tone,
  children,
}: {
  id: string;
  covers: Covers;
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
export const tileLabel =
  "relative z-10 block p-3 text-base leading-6 font-medium text-text [overflow-wrap:break-word] xl:p-4 xl:text-lg";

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
            <CategoryArt id={category.id} covers={category.covers} className={tileShape}>
              <span className={tileLabel}>{categoryName(category)}</span>
            </CategoryArt>
          </Link>
        </li>
      ))}
    </ul>
  );
}
