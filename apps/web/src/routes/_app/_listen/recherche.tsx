import { Link, createFileRoute } from "@tanstack/react-router";
import type { GenreTile, SearchPage } from "@ondify/shared";
import { CategoryGrid, GenreGrid } from "@/features/listen/category-art";
import { ArtistCards, BestResult } from "@/features/listen/search-results";
import { Section as Block, pageTitle, seeAll, sectionTitle } from "@/features/listen/section";
import { TrackList } from "@/features/listen/track-list";
import { getExplore, searchCatalog } from "@/server/listen.functions";

const TYPES = [
  { id: "tout", label: "Tout" },
  { id: "morceaux", label: "Morceaux" },
  { id: "artistes", label: "Artistes" },
  { id: "categories", label: "Catégories" },
  { id: "genres", label: "Genres" },
] as const;
type Type = (typeof TYPES)[number]["id"];
type Narrowed = Exclude<Type, "tout">;

type Search = { q: string; type?: Narrowed };

const isNarrowed = (value: unknown): value is Narrowed =>
  TYPES.some((item) => item.id !== "tout" && item.id === value);

/** One search over the library, ranked like a music app: the closest name first. The field
 *  itself sits in the layout (SearchHero), so it keeps its focus while results load. */
export const Route = createFileRoute("/_app/_listen/recherche")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const q = typeof search.q === "string" ? search.q.slice(0, 100) : "";
    return isNarrowed(search.type) ? { q, type: search.type } : { q };
  },
  // The type only changes what shows: switching it searches nothing again.
  loaderDeps: ({ search }) => ({ q: search.q.trim() }),
  loader: async ({ deps }) =>
    deps.q
      ? { found: await searchCatalog({ data: deps.q }), genres: [] }
      : { found: null, genres: (await getExplore()).genres.slice(0, 8) },
  head: () => ({ meta: [{ title: "Rechercher · Ondify" }] }),
  component: SearchRoute,
});

const quiet = "m-0 text-sm leading-5 text-muted";

function SearchRoute() {
  const { q } = Route.useLoaderDeps();
  const { found, genres } = Route.useLoaderData();
  return found ? <Results q={q} found={found} /> : <Browse genres={genres} />;
}

/** Before typing: a way in by genre, as music apps offer under their search. */
function Browse({ genres }: { genres: GenreTile[] }) {
  if (genres.length === 0) return null;
  return (
    <Block
      id="browse"
      title="Parcourir les genres"
      more={
        <Link to="/genres" className={seeAll}>
          Tout voir
        </Link>
      }
    >
      <GenreGrid genres={genres} />
    </Block>
  );
}

function Results({ q, found }: { q: string; found: SearchPage }) {
  const { type = "tout" } = Route.useSearch();
  const { best, tracks, artists, categories, genres } = found;
  const counts: Record<Type, number> = {
    tout: tracks.length + artists.length + categories.length + genres.length,
    morceaux: tracks.length,
    artistes: artists.length,
    categories: categories.length,
    genres: genres.length,
  };
  const source = { label: `Recherche « ${q} »`, href: `/recherche?q=${encodeURIComponent(q)}` };
  const shown = best ? 4 : 5;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={pageTitle}>Résultats pour « {q} »</h1>
        {counts.tout === 0 ? (
          <p className={quiet}>Rien trouvé. Vérifie l'orthographe ou essaie un autre mot.</p>
        ) : (
          !best &&
          type === "tout" &&
          tracks.length + artists.length > 0 && (
            <p className={quiet}>
              Aucun artiste ni morceau ne porte exactement ce nom : voici ce qui s'en approche.
            </p>
          )
        )}
      </div>

      {counts.tout > 0 && (
        <nav aria-label="Type de résultat" className="-mt-2 flex flex-wrap gap-x-5 gap-y-2">
          {TYPES.filter((item) => counts[item.id] > 0).map((item) => (
            <Link
              key={item.id}
              to="/recherche"
              search={item.id === "tout" ? { q } : { q, type: item.id }}
              replace
              // The router marks the current one; exact, or "Tout" would match every type too.
              activeOptions={{ exact: true }}
              className="text-sm leading-5 text-muted no-underline underline-offset-[6px] hover:text-text aria-[current=page]:font-medium aria-[current=page]:text-text aria-[current=page]:underline"
            >
              {item.label}
            </Link>
          ))}
        </nav>
      )}

      {type === "tout" && (
        <>
          {(best || tracks.length > 0) && (
            <div
              className={`grid gap-x-8 gap-y-10 ${best && tracks.length > 0 ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}
            >
              {best && (
                <Section id="best" title="Meilleur résultat">
                  <BestResult best={best} tracks={tracks} source={source} />
                </Section>
              )}
              {tracks.length > 0 && (
                <Section
                  id="tracks"
                  title="Morceaux"
                  q={q}
                  more={tracks.length > shown && "morceaux"}
                >
                  <TrackList tracks={tracks.slice(0, shown)} source={source} />
                </Section>
              )}
            </div>
          )}
          {artists.length > 0 && (
            <Section id="artists" title="Artistes" q={q} more={artists.length > 6 && "artistes"}>
              <ArtistCards artists={artists.slice(0, 6)} />
            </Section>
          )}
          {categories.length > 0 && (
            <Section
              id="categories"
              title="Catégories"
              q={q}
              more={categories.length > 4 && "categories"}
            >
              <CategoryGrid categories={categories.slice(0, 4)} />
            </Section>
          )}
          {genres.length > 0 && (
            <Section id="genres" title="Genres" q={q} more={genres.length > 4 && "genres"}>
              <GenreGrid genres={genres.slice(0, 4)} />
            </Section>
          )}
        </>
      )}
      {type === "morceaux" && <TrackList tracks={tracks} source={source} />}
      {type === "artistes" && <ArtistCards artists={artists} />}
      {type === "categories" && <CategoryGrid categories={categories} />}
      {type === "genres" && <GenreGrid genres={genres} />}
    </>
  );
}

/** A section of "Tout", with "Tout voir" when it shows only the first results. */
function Section({
  id,
  title,
  q = "",
  more = false,
  children,
}: {
  id: string;
  title: string;
  q?: string;
  more?: Narrowed | false;
  children: React.ReactNode;
}) {
  return (
    <section aria-labelledby={`found-${id}`} className="flex min-w-0 flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={`found-${id}`} className={sectionTitle}>
          {title}
        </h2>
        {more && (
          <Link to="/recherche" search={{ q, type: more }} replace className={seeAll}>
            Tout voir
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
