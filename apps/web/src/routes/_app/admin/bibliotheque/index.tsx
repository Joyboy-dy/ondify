import { useCallback } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  LIBRARY_STATES,
  formatDuration,
  libraryQuerySchema,
  type LibraryRow,
  type LibraryState,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ListSearch, Pager } from "@/features/admin/list-tools";
import { getLibrary } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/bibliotheque/")({
  validateSearch: libraryQuerySchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getLibrary({ data: deps }),
  head: () => ({ meta: [{ title: "Bibliothèque · Admin · Ondify" }] }),
  component: LibraryPage,
});

const STATE_LABELS: Record<LibraryState, string> = {
  tous: "Tous",
  "a-remplir": "À remplir",
  visibles: "Visibles",
  "en-conversion": "En conversion",
};

const EMPTY: Record<LibraryState, string> = {
  tous: "Aucun morceau pour l'instant.",
  "a-remplir": "Toutes les fiches sont remplies.",
  visibles: "Aucun morceau visible pour l'instant.",
  "en-conversion": "Aucune conversion en cours.",
};

function stateOf(track: LibraryRow): { text: string; tone: string } {
  if (track.status !== "READY") return { text: "Conversion en cours", tone: "text-muted" };
  if (!track.published) return { text: "Fiche à remplir", tone: "text-accent-text" };
  return { text: "Visible", tone: "text-text-2" };
}

const isState = (value: string): value is LibraryState =>
  LIBRARY_STATES.some((state) => state === value);

function LibraryPage() {
  const { rows, total, page, pageSize, counts } = Route.useLoaderData();
  const { q = "", etat = "tous" } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });

  // A new search or filter starts again at page 1; "tous" and an empty search leave the address.
  const search = useCallback(
    (query: string) =>
      void navigate({ search: (prev) => ({ ...prev, q: query || undefined, page: undefined }) }),
    [navigate],
  );
  const filter = (state: LibraryState) =>
    void navigate({
      search: (prev) => ({ ...prev, etat: state === "tous" ? undefined : state, page: undefined }),
    });
  const goTo = (next: number) => {
    void navigate({ search: (prev) => ({ ...prev, page: next === 1 ? undefined : next }) });
    window.scrollTo({ top: 0 });
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Bibliothèque</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Un morceau devient visible pour les auditeurs dès que sa fiche est enregistrée.
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-3">
        <ListSearch
          value={q}
          label="Chercher un morceau"
          placeholder="Un titre, un artiste"
          onSearch={search}
        />
        <div className="-mx-1 max-w-full overflow-x-auto px-1 py-1">
          <SegmentedControl
            aria-label="Afficher"
            value={etat}
            onValueChange={(value: string | null) => {
              if (value && isState(value)) filter(value);
            }}
          >
            <SegmentedControlIndicator />
            {LIBRARY_STATES.map((state) => (
              <SegmentedControlItem key={state} value={state} className="whitespace-nowrap">
                {STATE_LABELS[state]}
                <span className="ml-1.5 text-muted tabular-nums">{counts[state]}</span>
              </SegmentedControlItem>
            ))}
          </SegmentedControl>
        </div>
      </div>

      <section aria-label="Morceaux" className="flex flex-col gap-4">
        {rows.length === 0 ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">
            {q ? (
              `Aucun morceau ne correspond à « ${q} ».`
            ) : etat === "tous" ? (
              <>
                {EMPTY.tous}{" "}
                <Link to="/admin/importer" className="text-text underline underline-offset-4">
                  Importer des morceaux
                </Link>
              </>
            ) : (
              EMPTY[etat]
            )}
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {rows.map((track) => {
              const state = stateOf(track);
              return (
                <li key={track.id}>
                  <Link
                    to="/admin/bibliotheque/$id"
                    params={{ id: track.id }}
                    className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-4 rounded-[10px] px-3 py-2 text-text no-underline hover:bg-hover md:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.4fr)_56px_150px]"
                  >
                    <Artwork
                      image={track.cover}
                      kind="cover"
                      seed={track.id}
                      className="size-12 rounded-lg"
                    />
                    <span className="flex min-w-0 flex-col">
                      <span className="truncate text-sm leading-5 font-medium">{track.title}</span>
                      <span className="truncate text-xs leading-4 text-muted">
                        {track.artistName ?? "Artiste à renseigner"}
                      </span>
                    </span>
                    <span className="hidden truncate text-sm leading-5 text-muted md:block">
                      {track.categoryNames.join(", ")}
                    </span>
                    <span className="hidden text-sm leading-5 text-muted tabular-nums md:block">
                      {track.durationMs === null ? "" : formatDuration(track.durationMs)}
                    </span>
                    <span className={`text-right text-sm leading-5 ${state.tone}`}>
                      {state.text}
                    </span>
                  </Link>
                </li>
              );
            })}
          </ul>
        )}
        <Pager
          page={page}
          total={total}
          pageSize={pageSize}
          label="Pages de la bibliothèque"
          onPage={goTo}
        />
      </section>
    </>
  );
}
