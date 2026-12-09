import { useCallback } from "react";
import { createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import { DISCOVER_GENRES, genreById, platformNames, type DiscoverShelf } from "@ondify/shared";
import { ListSearch } from "@/components/list-tools";
import { TrackList } from "@/features/listen/track-list";
import { getDiscover } from "@/server/listen.functions";

type Search = { genre?: string; q?: string };

export const Route = createFileRoute("/_app/_listen/decouvrir")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const genre = typeof search.genre === "string" ? genreById(search.genre)?.id : undefined;
    const q = typeof search.q === "string" ? search.q.trim().slice(0, 100) : "";
    return { ...(genre ? { genre } : {}), ...(q ? { q } : {}) };
  },
  loaderDeps: ({ search }) => ({ genre: search.genre ?? "", q: search.q ?? "" }),
  loader: ({ deps }) => getDiscover({ data: deps }),
  head: () => ({ meta: [{ title: "Découvrir · Ondify" }] }),
  component: DiscoverPage,
});

const ALL = "tout";

function DiscoverPage() {
  const { genre, q } = Route.useLoaderDeps();
  const { shelves } = Route.useLoaderData();
  const navigate = useNavigate({ from: Route.fullPath });

  const search = useCallback(
    (query: string) => void navigate({ search: (prev) => ({ ...prev, q: query || undefined }) }),
    [navigate],
  );
  const address = new URLSearchParams({ ...(genre && { genre }), ...(q && { q }) }).toString();
  const source = { label: "Découvrir", href: address ? `/decouvrir?${address}` : "/decouvrir" };
  const names = shelves.map((shelf) => platformNames[shelf.platform]);

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Découvrir</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Des morceaux d'artistes indépendants, venus d'autres plateformes. Ils s'écoutent ici, mais
          ne se téléchargent pas.
        </p>
      </div>

      <div className="-mt-4 flex flex-wrap items-center gap-3">
        <ListSearch
          value={q}
          label="Chercher dans Découvrir"
          placeholder="Chercher dans Découvrir"
          onSearch={search}
        />
        {/* A search covers every genre. */}
        {!q && (
          <div className="-mx-1 max-w-full overflow-x-auto px-1 py-1">
            <SegmentedControl
              aria-label="Genre"
              value={genre || ALL}
              onValueChange={(value: string | null) => {
                if (value)
                  void navigate({
                    search: (prev) => ({ ...prev, genre: value === ALL ? undefined : value }),
                  });
              }}
            >
              <SegmentedControlIndicator />
              <SegmentedControlItem value={ALL} className="whitespace-nowrap">
                Tout
              </SegmentedControlItem>
              {DISCOVER_GENRES.map((each) => (
                <SegmentedControlItem key={each.id} value={each.id} className="whitespace-nowrap">
                  {each.label}
                </SegmentedControlItem>
              ))}
            </SegmentedControl>
          </div>
        )}
      </div>

      {shelves.length === 0 ? (
        <p className="m-0 text-muted">
          Découvrir ne se charge pas pour l'instant. Réessaie dans un moment.
        </p>
      ) : (
        <div className="flex flex-wrap gap-10">
          {shelves.map((shelf) => (
            <Shelf key={shelf.platform} shelf={shelf} searched={q} source={source} />
          ))}
        </div>
      )}

      {names.length > 0 && (
        <p className="m-0 text-xs leading-4 text-muted">
          Morceaux fournis par {names.join(" et ")}. Chacun garde la licence choisie par son artiste
          : la flèche ouvre sa page.
        </p>
      )}
    </>
  );
}

function Shelf({
  shelf,
  searched,
  source,
}: {
  shelf: DiscoverShelf;
  searched: string;
  source: { label: string; href: string };
}) {
  const name = platformNames[shelf.platform];
  const id = `shelf-${shelf.platform}`;
  return (
    <section aria-labelledby={id} className="flex min-w-0 flex-[1_1_420px] flex-col gap-3">
      <h2 id={id} className="m-0 text-xl leading-7 font-medium">
        {searched ? `Sur ${name}` : `Cette semaine sur ${name}`}
      </h2>
      {shelf.failed ? (
        <p className="m-0 text-muted">
          {name} ne répond pas pour l'instant. Réessaie dans un moment.
        </p>
      ) : shelf.tracks.length === 0 ? (
        <p className="m-0 text-muted">
          {searched ? `Rien sur ${name} pour « ${searched} ».` : `Rien sur ${name} pour ce genre.`}
        </p>
      ) : (
        <TrackList tracks={shelf.tracks} source={source} />
      )}
    </section>
  );
}
