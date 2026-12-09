import { useCallback } from "react";
import { Link, createFileRoute, getRouteApi } from "@tanstack/react-router";
import { PlusIcon } from "@phosphor-icons/react/ssr";
import { LIBRARY_TYPES, listQuerySchema, type LibraryType } from "@ondify/shared";
import { ListSearch, Pager } from "@/components/list-tools";
import { quietButton } from "@/components/quiet-button";
import { Section, pageTitle, seeAll } from "@/features/listen/section";
import {
  LIBRARY_TABS,
  LikedRow,
  NewPlaylist,
  ShelfRow,
  libraryTab,
  shelfItems,
} from "@/features/listen/shelf";
import { getLibrary } from "@/server/listen.functions";

/** Only what differs from the start: a bare link opens "Tout". */
type Search = { type?: LibraryType; q?: string; page?: number };

/** The whole library: everything at a glance, or one kind at a time, searched and paged. */
export const Route = createFileRoute("/_app/_listen/bibliotheque")({
  validateSearch: (search: Record<string, unknown>): Search => {
    const { q, page } = listQuerySchema.parse(search);
    const type = LIBRARY_TYPES.find((entry) => entry === search.type);
    if (!type) return {};
    return { type, ...(q ? { q } : {}), ...(page && page > 1 ? { page } : {}) };
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps: { type, q = "", page = 1 } }) =>
    type ? getLibrary({ data: { type, q, page } }) : null,
  head: () => ({ meta: [{ title: "Bibliothèque · Ondify" }] }),
  component: LibraryPage,
});

const layout = getRouteApi("/_app/_listen");
const grid = "-mx-2 m-0 grid list-none gap-0.5 p-0 sm:grid-cols-2 xl:grid-cols-3";
/** How many of each kind "Tout" shows before "Tout voir". */
const GLANCE = 6;

const TITLES: Record<LibraryType, string> = {
  playlists: "Playlists",
  categories: "Catégories",
  artists: "Artistes",
};
const NOTHING: Record<LibraryType, string> = {
  playlists: "Aucune playlist pour l'instant.",
  categories: "Aucune catégorie pour l'instant.",
  artists: "Aucun artiste pour l'instant.",
};

function LibraryPage() {
  const { type } = Route.useSearch();
  return (
    <>
      <div className="flex flex-col gap-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className={pageTitle}>Bibliothèque</h1>
          <NewPlaylist>
            {(open) => (
              <button type="button" onClick={open} className={`${quietButton} h-10`}>
                <PlusIcon size={18} aria-hidden="true" />
                Nouvelle playlist
              </button>
            )}
          </NewPlaylist>
        </div>
        <nav aria-label="Afficher" className="rail fade-x">
          <div className="flex w-max gap-5 pt-1 pb-2.5">
            {LIBRARY_TABS.map(({ value, label }) => (
              <Link
                key={value}
                to="/bibliotheque"
                search={value === "all" ? {} : { type: value }}
                // The router marks only an exact match; a searched or later page of a kind is
                // still that kind.
                activeOptions={{ exact: true }}
                aria-current={(type ?? "all") === value ? "page" : undefined}
                className={libraryTab}
              >
                {label}
              </Link>
            ))}
          </div>
        </nav>
      </div>
      {type ? <OneKind type={type} /> : <AtAGlance />}
    </>
  );
}

/** "Tout": the first of each kind, each with a way to the whole list. */
function AtAGlance() {
  const shelf = layout.useLoaderData();
  return (
    <>
      {LIBRARY_TYPES.map((type) => {
        const items = shelfItems(shelf, type).slice(0, GLANCE);
        // Liked tracks lead the playlists, so that section always shows.
        const liked = type === "playlists";
        if (items.length === 0 && !liked) return null;
        return (
          <Section
            key={type}
            id={type}
            title={TITLES[type]}
            more={
              shelf.totals[type] > items.length && (
                <Link to="/bibliotheque" search={{ type }} className={seeAll}>
                  Tout voir
                </Link>
              )
            }
          >
            <ul className={grid}>
              {liked && (
                <li>
                  <LikedRow count={shelf.likedCount} />
                </li>
              )}
              {items.map((item) => (
                <li key={item.id}>
                  <ShelfRow item={item} />
                </li>
              ))}
            </ul>
          </Section>
        );
      })}
    </>
  );
}

function OneKind({ type }: { type: LibraryType }) {
  const list = Route.useLoaderData();
  const shelf = layout.useLoaderData();
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const onSearch = useCallback(
    (next: string) => void navigate({ search: next ? { type, q: next } : { type }, replace: true }),
    [navigate, type],
  );
  if (!list) return null;
  const withLiked = type === "playlists" && !q && list.page === 1;
  return (
    <>
      <ListSearch
        value={q}
        label={`Chercher dans ${TITLES[type].toLowerCase()}`}
        placeholder="Chercher par nom"
        onSearch={onSearch}
      />
      {list.rows.length > 0 || withLiked ? (
        <ul className={grid}>
          {withLiked && (
            <li>
              <LikedRow count={shelf.likedCount} />
            </li>
          )}
          {list.rows.map((item) => (
            <li key={item.id}>
              <ShelfRow item={item} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="m-0 text-sm leading-5 text-muted">
          {q ? `Rien ne correspond à « ${q} ».` : NOTHING[type]}
        </p>
      )}
      <Pager
        page={list.page}
        total={list.total}
        pageSize={list.pageSize}
        label={`Pages : ${TITLES[type].toLowerCase()}`}
        onPage={(page) => void navigate({ search: (prev) => ({ ...prev, page }) })}
      />
    </>
  );
}
