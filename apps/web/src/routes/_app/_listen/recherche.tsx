import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { CategoryGrid } from "@/features/listen/category-art";
import { ArtistList, TrackList } from "@/features/listen/track-list";
import { searchCatalog } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/recherche")({
  validateSearch: (search: Record<string, unknown>): { q: string } => ({
    q: typeof search.q === "string" ? search.q.slice(0, 100) : "",
  }),
  loaderDeps: ({ search }) => ({ q: search.q.trim() }),
  loader: ({ deps }) => searchCatalog({ data: deps.q }),
  head: () => ({ meta: [{ title: "Rechercher · Ondify" }] }),
  component: SearchPage,
});

const layout = getRouteApi("/_app/_listen");

function SearchPage() {
  const { q } = Route.useLoaderDeps();
  const { tracks, artists } = Route.useLoaderData();
  const { categories } = layout.useLoaderData();
  return (
    <>
      <h1 className="m-0 text-[28px] leading-[34px] font-medium">
        {q ? `Résultats pour « ${q} »` : "Rechercher"}
      </h1>
      {!q ? (
        <>
          <p className="m-0 -mt-6 text-muted">
            Tape un titre ou le nom d'un artiste dans le champ du haut.
          </p>
          {categories.length > 0 && (
            <section aria-labelledby="browse-title" className="flex flex-col gap-4">
              <h2 id="browse-title" className="m-0 text-xl leading-7 font-medium">
                Parcourir les catégories
              </h2>
              <CategoryGrid categories={categories} />
            </section>
          )}
        </>
      ) : tracks.length === 0 && artists.length === 0 ? (
        <p className="m-0 -mt-6 text-muted">
          Rien ne correspond. Vérifie l'orthographe ou essaie un autre mot.
        </p>
      ) : (
        <div className="flex flex-wrap gap-10">
          {tracks.length > 0 && (
            <section
              aria-labelledby="found-tracks"
              className="flex min-w-0 flex-[2_1_480px] flex-col gap-3"
            >
              <h2 id="found-tracks" className="m-0 text-xl leading-7 font-medium">
                Morceaux
              </h2>
              <TrackList
                tracks={tracks}
                source={{
                  label: `Recherche « ${q} »`,
                  href: `/recherche?q=${encodeURIComponent(q)}`,
                }}
              />
            </section>
          )}
          {artists.length > 0 && (
            <section
              aria-labelledby="found-artists"
              className="flex min-w-0 flex-[1_1_260px] flex-col gap-3"
            >
              <h2 id="found-artists" className="m-0 text-xl leading-7 font-medium">
                Artistes
              </h2>
              <ArtistList artists={artists} />
            </section>
          )}
        </div>
      )}
    </>
  );
}
