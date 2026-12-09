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
  children,
}: {
  id: string;
  covers: Covers;
  className: string;
  children?: React.ReactNode;
}) {
  const [front, back] = covers;
  return (
    <div
      aria-hidden={children ? undefined : "true"}
      style={{ "--tone": toneFor(id) } as CSSProperties}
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

/** The tiles that open each category: its name on its tone, the covers in the corner. */
export function CategoryGrid({ categories }: { categories: ShelfCategory[] }) {
  return (
    <div className="grid grid-cols-[repeat(auto-fill,minmax(min(160px,100%),1fr))] gap-4">
      {categories.map((category) => (
        <Link
          key={category.id}
          to="/categories/$id"
          params={{ id: category.id }}
          className="group block rounded-xl no-underline"
        >
          <CategoryArt
            id={category.id}
            covers={category.covers}
            className="aspect-[4/3] rounded-xl"
          >
            <span className="relative z-10 block p-4 text-lg leading-6 font-medium text-text [overflow-wrap:break-word]">
              {categoryName(category)}
            </span>
          </CategoryArt>
        </Link>
      ))}
    </div>
  );
}
