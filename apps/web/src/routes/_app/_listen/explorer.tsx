import { Link, createFileRoute } from "@tanstack/react-router";
import { CategoryGrid, GenreGrid } from "@/features/listen/category-art";
import { ArtistCards } from "@/features/listen/search-results";
import { Section, pageTitle, seeAll } from "@/features/listen/section";
import { getExplore } from "@/server/listen.functions";

/** A first look at the genres, categories and artists; each "Tout voir" leads to the whole list. */
export const Route = createFileRoute("/_app/_listen/explorer")({
  head: () => ({ meta: [{ title: "Explorer · Ondify" }] }),
  loader: () => getExplore(),
  component: ExplorePage,
});

function ExplorePage() {
  const { genres, categories, artists, totals } = Route.useLoaderData();
  const empty = genres.length + categories.length + artists.length === 0;
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={pageTitle}>Explorer</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          {empty
            ? "Rien à explorer pour l'instant : les genres, catégories et artistes apparaîtront ici avec les premiers morceaux."
            : "Les genres, les catégories et les artistes de la bibliothèque."}
        </p>
      </div>
      {genres.length > 0 && (
        <Section
          id="genres"
          title="Genres"
          more={
            totals.genres > genres.length && (
              <Link to="/genres" className={seeAll}>
                Tout voir
              </Link>
            )
          }
        >
          <GenreGrid genres={genres} />
        </Section>
      )}
      {categories.length > 0 && (
        <Section
          id="categories"
          title="Catégories"
          more={
            totals.categories > categories.length && (
              <Link to="/bibliotheque" search={{ type: "categories" }} className={seeAll}>
                Tout voir
              </Link>
            )
          }
        >
          <CategoryGrid categories={categories} />
        </Section>
      )}
      {artists.length > 0 && (
        <Section
          id="artists"
          title="Artistes"
          more={
            totals.artists > artists.length && (
              <Link to="/bibliotheque" search={{ type: "artists" }} className={seeAll}>
                Tout voir
              </Link>
            )
          }
        >
          <ArtistCards artists={artists} />
        </Section>
      )}
    </>
  );
}
