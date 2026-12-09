import { Link, createFileRoute } from "@tanstack/react-router";
import { ArrowLeftIcon } from "@phosphor-icons/react/ssr";
import { genreById } from "@ondify/shared";
import { DiscoverShelves } from "@/features/discover/discover-shelves";
import { GenreGrid } from "@/features/discover/genre-grid";
import { getDiscover } from "@/server/listen.functions";

type Search = { genre?: string };

/** Searching Découvrir happens in the one search of the app: this page only browses. */
export const Route = createFileRoute("/_app/_listen/decouvrir")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const genre = typeof search.genre === "string" ? genreById(search.genre)?.id : undefined;
    return genre ? { genre } : {};
  },
  loaderDeps: ({ search }) => ({ genre: search.genre ?? "" }),
  loader: ({ deps }) => getDiscover({ data: { genre: deps.genre, q: "" } }),
  head: () => ({ meta: [{ title: "Découvrir · Ondify" }] }),
  component: DiscoverPage,
});

function DiscoverPage() {
  const genre = genreById(Route.useLoaderDeps().genre);
  const { shelves } = Route.useLoaderData();

  if (genre) {
    return (
      <>
        <div className="flex flex-col gap-1">
          <Link
            to="/decouvrir"
            className="-ml-1 inline-flex items-center gap-1.5 self-start rounded-md px-1 text-sm leading-5 text-muted no-underline hover:text-text"
          >
            <ArrowLeftIcon size={16} aria-hidden="true" />
            Découvrir
          </Link>
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">{genre.label}</h1>
        </div>
        <DiscoverShelves
          shelves={shelves}
          source={{ label: `Découvrir · ${genre.label}`, href: `/decouvrir?genre=${genre.id}` }}
        />
      </>
    );
  }

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Découvrir</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Des artistes indépendants venus d'autres plateformes : leurs morceaux s'écoutent ici, sans
          téléchargement.
        </p>
      </div>
      <section aria-labelledby="genres-title" className="flex flex-col gap-4">
        <h2 id="genres-title" className="m-0 text-xl leading-7 font-medium">
          Genres
        </h2>
        <GenreGrid />
      </section>
      <DiscoverShelves shelves={shelves} source={{ label: "Découvrir", href: "/decouvrir" }} />
    </>
  );
}
