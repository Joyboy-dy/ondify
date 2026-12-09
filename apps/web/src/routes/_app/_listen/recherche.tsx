import { Await, Link, createFileRoute, getRouteApi } from "@tanstack/react-router";
import { platformNames, type PlatformSearch, type SearchPage } from "@ondify/shared";
import { GenreGridLater } from "@/features/discover/genre-grid";
import { CategoryGrid } from "@/features/listen/category-art";
import { ArtistCards, BestResult } from "@/features/listen/search-results";
import { TrackList } from "@/features/listen/track-list";
import { getGenreCovers, searchCatalog, searchPlatforms } from "@/server/listen.functions";

const TYPES = [
  { id: "tout", label: "Tout" },
  { id: "morceaux", label: "Morceaux" },
  { id: "artistes", label: "Artistes" },
  { id: "categories", label: "Catégories" },
] as const;
type Type = (typeof TYPES)[number]["id"];
type Narrowed = Exclude<Type, "tout">;

type Search = { q: string; type?: Narrowed };

const isNarrowed = (value: unknown): value is Narrowed =>
  TYPES.some((item) => item.id !== "tout" && item.id === value);

/** One search for everything, ranked like a music app: the library and Découvrir's platforms. */
export const Route = createFileRoute("/_app/_listen/recherche")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const q = typeof search.q === "string" ? search.q.slice(0, 100) : "";
    return isNarrowed(search.type) ? { q, type: search.type } : { q };
  },
  // The type only changes what shows: switching it searches nothing again.
  loaderDeps: ({ search }) => ({ q: search.q.trim() }),
  loader: async ({ deps }) =>
    deps.q
      ? {
          own: await searchCatalog({ data: deps.q }),
          // Not awaited: the platforms can take seconds, the library shows meanwhile.
          outside: searchPlatforms({ data: deps.q }),
          covers: null,
        }
      : // Not awaited either: the tiles show at once, their covers when Audius answers.
        { own: null, outside: null, covers: getGenreCovers() },
  head: () => ({ meta: [{ title: "Rechercher · Ondify" }] }),
  component: SearchPage,
});

const layout = getRouteApi("/_app/_listen");
const pageTitle = "m-0 text-[28px] leading-[34px] font-medium [overflow-wrap:anywhere]";
const sectionTitle = "m-0 text-xl leading-7 font-medium";
const quiet = "m-0 text-sm leading-5 text-muted";

function SearchPage() {
  const { q } = Route.useLoaderDeps();
  const { own, outside, covers } = Route.useLoaderData();
  if (!own || !outside) return <Browse covers={covers} />;
  return (
    <Await promise={outside} fallback={<Results q={q} own={own} outside="pending" />}>
      {(found) => <Results q={q} own={own} outside={found} />}
    </Await>
  );
}

function Browse({ covers }: { covers: ReturnType<typeof getGenreCovers> | null }) {
  const { categories } = layout.useLoaderData();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={pageTitle}>Rechercher</h1>
        <p className={quiet}>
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
        {covers && <GenreGridLater covers={covers} />}
      </section>
    </>
  );
}

/** The library's results, then the platforms' after them; space is kept for those still
 *  coming, so nothing jumps when they arrive. */
function Results({
  q,
  own,
  outside,
}: {
  q: string;
  own: SearchPage;
  /** Null when the API did not answer for the platforms. */
  outside: PlatformSearch | null | "pending";
}) {
  const { type = "tout" } = Route.useSearch();
  const pending = outside === "pending";
  const theirs = pending ? null : outside;
  const best = own.best ?? theirs?.best ?? null;
  const tracks = [...own.tracks, ...(theirs?.tracks ?? [])];
  const artists = [...own.artists, ...(theirs?.artists ?? [])];
  const { categories } = own;
  const counts: Record<Type, number> = {
    tout: tracks.length + artists.length + categories.length,
    morceaux: tracks.length,
    artistes: artists.length,
    categories: categories.length,
  };
  const source = { label: `Recherche « ${q} »`, href: `/recherche?q=${encodeURIComponent(q)}` };
  const credited = new Set(
    tracks.flatMap((track) => (track.origin ? [track.origin.platform] : [])),
  );
  const names = (platforms: Iterable<keyof typeof platformNames>) =>
    [...platforms].map((platform) => platformNames[platform]).join(" et ");
  const silent =
    outside === null
      ? "Les autres plateformes ne répondent"
      : theirs?.unreachable.length
        ? `${names(theirs.unreachable)} ne répond`
        : null;
  const shown = best ? 4 : 5;

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className={pageTitle}>Résultats pour « {q} »</h1>
        {pending ? (
          <p role="status" className={quiet}>
            Recherche sur les autres plateformes…
          </p>
        ) : counts.tout === 0 ? (
          <p className={quiet}>Rien trouvé. Vérifie l'orthographe ou essaie un autre mot.</p>
        ) : (
          !best &&
          type === "tout" && (
            <p className={quiet}>
              Aucun artiste ni morceau ne porte exactement ce nom : voici ce qui s'en approche.
            </p>
          )
        )}
        {silent && <p className={quiet}>{silent} pas pour l'instant. Réessaie dans un moment.</p>}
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
          {(best || tracks.length > 0 || pending) && (
            <div
              className={`grid gap-x-8 gap-y-10 ${(best || pending) && (tracks.length > 0 || pending) ? "lg:grid-cols-[minmax(0,2fr)_minmax(0,3fr)]" : ""}`}
            >
              {(best || pending) && (
                <Section id="best" title="Meilleur résultat">
                  {best ? (
                    <BestResult best={best} tracks={tracks} source={source} />
                  ) : (
                    <div aria-hidden="true" className={`h-[214px] rounded-2xl ${shimmer}`} />
                  )}
                </Section>
              )}
              {(tracks.length > 0 || pending) && (
                <Section
                  id="tracks"
                  title="Morceaux"
                  q={q}
                  more={tracks.length > shown && "morceaux"}
                >
                  <TrackList tracks={tracks.slice(0, shown)} source={source} />
                  {pending && <RowsComing count={shown - Math.min(tracks.length, shown)} />}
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
        </>
      )}
      {type === "morceaux" && <TrackList tracks={tracks} source={source} />}
      {type === "artistes" && <ArtistCards artists={artists} />}
      {type === "categories" && <CategoryGrid categories={categories} />}

      {credited.size > 0 && type !== "artistes" && type !== "categories" && (
        <p className="m-0 text-xs leading-4 text-muted">
          Morceaux marqués d'une flèche : fournis par {names(credited)}. Chacun garde la licence
          choisie par son artiste : la flèche ouvre sa page.
        </p>
      )}
    </>
  );
}

const shimmer = "bg-surface motion-safe:animate-pulse";

/** Rows kept for the tracks the platforms have not sent yet. */
function RowsComing({ count }: { count: number }) {
  if (count <= 0) return null;
  return (
    <div aria-hidden="true" className="-mt-3 flex flex-col">
      {Array.from({ length: count }, (_, index) => (
        <div key={index} className="flex h-14 items-center gap-4 px-3">
          <span className="w-6" />
          <span className={`size-10 rounded-md ${shimmer}`} />
          <span className={`h-3 w-2/5 rounded ${shimmer}`} />
        </div>
      ))}
    </div>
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
          <Link
            to="/recherche"
            search={{ q, type: more }}
            replace
            className="text-sm leading-5 font-medium text-muted no-underline hover:text-text hover:underline"
          >
            Tout voir
          </Link>
        )}
      </div>
      {children}
    </section>
  );
}
