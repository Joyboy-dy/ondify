import { useCallback } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { CheckIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  artistsQuerySchema,
  type ArtistOption,
  type ArtistSort,
  type ArtistsQuery,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { FormAlert } from "@/components/form-alert";
import { FilterSelect, ListSearch, Pager } from "@/components/list-tools";
import { quietButton } from "@/components/quiet-button";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getArtists } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/artistes/")({
  validateSearch: artistsQuerySchema,
  loaderDeps: ({ search }) => search,
  loader: ({ deps }) => getArtists({ data: deps }),
  head: () => ({ meta: [{ title: "Artistes · Admin · Ondify" }] }),
  component: ArtistsPage,
});

const SORT_ITEMS: { value: ArtistSort; label: string }[] = [
  { value: "nom", label: "Par nom" },
  { value: "recents", label: "Les plus récents" },
  { value: "morceaux", label: "Le plus de morceaux" },
];

const count = (n: number) => (n === 0 ? "Aucun morceau" : n === 1 ? "1 morceau" : `${n} morceaux`);

function ArtistsPage() {
  const { rows: artists, total, page, pageSize } = Route.useLoaderData();
  const { q = "", tri = "nom", photo } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const change = useCallback(
    (next: Partial<ArtistsQuery>) =>
      void navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }) }),
    [navigate],
  );
  const search = useCallback((query: string) => change({ q: query || undefined }), [change]);
  const goTo = (next: number) => {
    void navigate({ search: (prev) => ({ ...prev, page: next === 1 ? undefined : next }) });
    window.scrollTo({ top: 0 });
  };

  // Adding a name that already exists opens that artist: the API matches names without case.
  const add = useSubmit(async (form) => {
    const result = await callApi<ArtistOption>("/admin/artists", {
      name: String(form.get("name") ?? ""),
    });
    if (!result.ok) return result.message;
    await navigate({ to: "/admin/artistes/$id", params: { id: result.data.id } });
    return null;
  });

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Artistes</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Une fiche par artiste : photo, quelques mots et ses liens. Les auditeurs la voient avec
          ses morceaux.
        </p>
      </div>

      <form method="post" onSubmit={add.onSubmit} className="flex flex-wrap items-end gap-3">
        <Field className="min-w-[200px] flex-[1_1_260px] md:max-w-[420px]">
          <FieldLabel>Nouvel artiste</FieldLabel>
          <Input name="name" required maxLength={120} autoComplete="off" />
        </Field>
        <Button
          type="submit"
          focusableWhenDisabled
          disabled={add.pending}
          className={`${quietButton} h-[52px]`}
        >
          Créer la fiche
        </Button>
      </form>
      <FormAlert message={add.error} />

      <div className="flex flex-wrap items-center gap-2">
        <ListSearch
          value={q}
          label="Chercher un artiste"
          placeholder="Un nom d'artiste"
          onSearch={search}
        />
        <FilterSelect
          label="Trier"
          value={tri}
          items={SORT_ITEMS}
          onChange={(value) => change({ tri: value === "nom" ? undefined : value })}
        />
        <label className="inline-flex h-10 cursor-pointer items-center gap-2.5 px-2 text-sm leading-5 text-text-2">
          <Checkbox
            checked={photo === "sans"}
            onCheckedChange={(checked) => change({ photo: checked === true ? "sans" : undefined })}
          >
            <CheckboxIndicator>
              <CheckIcon size={12} weight="bold" aria-hidden="true" />
            </CheckboxIndicator>
          </Checkbox>
          Sans photo
        </label>
      </div>

      {artists.length === 0 ? (
        <p className="m-0 px-3 text-sm leading-5 text-muted">
          {q
            ? `Aucun artiste ne correspond à « ${q} ».`
            : photo
              ? "Tous les artistes ont une photo."
              : "Aucun artiste pour l'instant. Tu peux aussi en créer un depuis la fiche d'un morceau."}
        </p>
      ) : (
        <ul aria-label="Liste des artistes" className="m-0 flex list-none flex-col p-0">
          {artists.map((artist) => (
            <li key={artist.id}>
              <Link
                to="/admin/artistes/$id"
                params={{ id: artist.id }}
                className="flex items-center gap-4 rounded-[10px] px-3 py-2 text-text no-underline hover:bg-hover"
              >
                <Artwork
                  image={artist.photo}
                  kind="photo"
                  seed={artist.id}
                  className="size-12 flex-none"
                />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">{artist.name}</span>
                  <span className="text-xs leading-4 text-muted">{count(artist.trackCount)}</span>
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
      <Pager
        page={page}
        total={total}
        pageSize={pageSize}
        label="Pages des artistes"
        onPage={goTo}
      />
    </>
  );
}
