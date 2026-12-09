import { useCallback } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { listQuerySchema } from "@ondify/shared";
import { ListSearch, Pager } from "@/components/list-tools";
import { GenreGrid } from "@/features/listen/category-art";
import { pageTitle } from "@/features/listen/section";
import { getGenres } from "@/server/listen.functions";

/** Every genre, a page at a time, in the admin's order. */
export const Route = createFileRoute("/_app/_listen/genres/")({
  validateSearch: (search: Record<string, unknown>): { q?: string; page?: number } => {
    const { q, page } = listQuerySchema.parse(search);
    return { ...(q ? { q } : {}), ...(page && page > 1 ? { page } : {}) };
  },
  loaderDeps: ({ search }) => search,
  loader: ({ deps: { q = "", page = 1 } }) => getGenres({ data: { q, page } }),
  head: () => ({ meta: [{ title: "Genres · Ondify" }] }),
  component: GenresPage,
});

function GenresPage() {
  const { rows, total, page, pageSize } = Route.useLoaderData();
  const { q = "" } = Route.useSearch();
  const navigate = Route.useNavigate();
  const onSearch = useCallback(
    (next: string) => void navigate({ search: next ? { q: next } : {}, replace: true }),
    [navigate],
  );
  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-4">
        <h1 className={pageTitle}>Genres</h1>
        <ListSearch
          value={q}
          label="Chercher un genre"
          placeholder="Chercher un genre"
          onSearch={onSearch}
        />
      </div>
      {rows.length > 0 ? (
        <GenreGrid genres={rows} />
      ) : (
        <p className="m-0 text-sm leading-5 text-muted">
          {q ? `Aucun genre ne correspond à « ${q} ».` : "Aucun genre pour l'instant."}
        </p>
      )}
      <Pager
        page={page}
        total={total}
        pageSize={pageSize}
        label="Pages des genres"
        onPage={(next) => void navigate({ search: (prev) => ({ ...prev, page: next }) })}
      />
    </>
  );
}
