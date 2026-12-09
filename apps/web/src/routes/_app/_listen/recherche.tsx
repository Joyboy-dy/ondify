import { Await, createFileRoute, getRouteApi } from "@tanstack/react-router";
import { DiscoverShelves } from "@/features/discover/discover-shelves";
import { GenreGrid } from "@/features/discover/genre-grid";
import { CategoryGrid } from "@/features/listen/category-art";
import { ArtistList, TrackList } from "@/features/listen/track-list";
import { getDiscover, searchCatalog } from "@/server/listen.functions";

/** One search for everything: the library, then Découvrir's platforms, which answer slower. */
export const Route = createFileRoute("/_app/_listen/recherche")({
  validateSearch: (search: Record<string, unknown>): { q: string } => ({
    q: typeof search.q === "string" ? search.q.slice(0, 100) : "",
  }),
  loaderDeps: ({ search }) => ({ q: search.q.trim() }),
  loader: async ({ deps }) => ({
    found: await searchCatalog({ data: deps.q }),
    // Not awaited: the library results show first, the platforms' when they arrive.
    outside: deps.q ? getDiscover({ data: { genre: "", q: deps.q } }) : null,
  }),
  head: () => ({ meta: [{ title: "Rechercher · Ondify" }] }),
  component: SearchPage,
});

const layout = getRouteApi("/_app/_listen");
const pageTitle = "m-0 text-[28px] leading-[34px] font-medium [overflow-wrap:anywhere]";
const sectionTitle = "m-0 text-xl leading-7 font-medium";

function Browse() {
  const { categories } = layout.useLoaderData();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={pageTitle}>Rechercher</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Un titre ou un nom d'artiste : la recherche couvre ta bibliothèque et Découvrir.
        </p>
      </div>
      {categories.length > 0 && (
        <section aria-labelledby="browse-title" className="flex flex-col gap-4">
          <h2 id="browse-title" className={sectionTitle}>
            Catégories
          </h2>
          <CategoryGrid categories={categories} />
        </section>
      )}
      <section aria-labelledby="genres-title" className="flex flex-col gap-4">
        <h2 id="genres-title" className={sectionTitle}>
          Genres de Découvrir
        </h2>
        <GenreGrid />
      </section>
    </>
  );
}

function SearchPage() {
  const { q } = Route.useLoaderDeps();
  const { found, outside } = Route.useLoaderData();
  if (!q) return <Browse />;
  const { tracks, artists } = found;
  const nothing = tracks.length === 0 && artists.length === 0;
  const source = { label: `Recherche « ${q} »`, href: `/recherche?q=${encodeURIComponent(q)}` };
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={pageTitle}>Résultats pour « {q} »</h1>
        {nothing && (
          <p className="m-0 text-sm leading-5 text-muted">
            Rien dans ta bibliothèque. Vérifie l'orthographe ou essaie un autre mot.
          </p>
        )}
      </div>
      {!nothing && (
        <div className="flex flex-wrap gap-10">
          {tracks.length > 0 && (
            <section
              aria-labelledby="found-tracks"
              className="flex min-w-0 flex-[2_1_480px] flex-col gap-3"
            >
              <h2 id="found-tracks" className={sectionTitle}>
                Dans ta bibliothèque
              </h2>
              <TrackList tracks={tracks} source={source} />
            </section>
          )}
          {artists.length > 0 && (
            <section
              aria-labelledby="found-artists"
              className="flex min-w-0 flex-[1_1_260px] flex-col gap-3"
            >
              <h2 id="found-artists" className={sectionTitle}>
                Artistes
              </h2>
              <ArtistList artists={artists} />
            </section>
          )}
        </div>
      )}
      {outside && (
        <Await
          promise={outside}
          fallback={
            <p aria-busy="true" className="m-0 text-muted">
              Recherche sur les autres plateformes…
            </p>
          }
        >
          {(page) => <DiscoverShelves shelves={page.shelves} source={source} searched={q} />}
        </Await>
      )}
    </>
  );
}
