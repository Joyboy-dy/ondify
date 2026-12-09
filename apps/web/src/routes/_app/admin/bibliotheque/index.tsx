import { useState } from "react";
import { Link, createFileRoute, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { formatDuration, type CategoryRow, type LibraryRow } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ConfirmAction } from "@/components/confirm-action";
import { FormAlert } from "@/components/form-alert";
import { quietButton } from "@/components/quiet-button";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getLibrary } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/bibliotheque/")({
  loader: () => getLibrary(),
  head: () => ({ meta: [{ title: "Bibliothèque · Admin · Ondify" }] }),
  component: LibraryPage,
});

function stateOf(track: LibraryRow): { text: string; tone: string } {
  if (track.status !== "READY") return { text: "Conversion en cours", tone: "text-muted" };
  if (!track.published) return { text: "Fiche à remplir", tone: "text-accent-text" };
  return { text: "Visible", tone: "text-text-2" };
}

const count = (n: number) => (n === 1 ? "1 morceau" : `${n} morceaux`);

function LibraryPage() {
  const { tracks, categories } = Route.useLoaderData();
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Bibliothèque</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Un morceau devient visible pour les auditeurs dès que sa fiche est enregistrée.
        </p>
      </div>

      <section aria-label="Morceaux" className="flex flex-col">
        {tracks.length === 0 ? (
          <p className="m-0 text-sm leading-5 text-muted">
            Aucun morceau pour l'instant.{" "}
            <Link to="/admin/importer" className="text-text underline underline-offset-4">
              Importer des morceaux
            </Link>
          </p>
        ) : (
          <ul className="m-0 flex list-none flex-col p-0">
            {tracks.map((track) => {
              const state = stateOf(track);
              return (
                <li key={track.id}>
                  <Link
                    to="/admin/bibliotheque/$id"
                    params={{ id: track.id }}
                    className="grid grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-4 rounded-[10px] px-3 py-2 text-text no-underline hover:bg-hover md:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.4fr)_56px_150px]"
                  >
                    <Artwork image={track.cover} kind="cover" className="size-12 rounded-lg" />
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
      </section>

      <Categories categories={categories} />
    </>
  );
}

function Categories({ categories }: { categories: CategoryRow[] }) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A new key empties the "new category" form once the category exists.
  const [addKey, setAddKey] = useState(0);

  const add = useSubmit(async (form) => {
    const result = await callApi("/admin/categories", { name: String(form.get("name") ?? "") });
    if (!result.ok) return result.message;
    setAddKey((key) => key + 1);
    await router.invalidate();
    return null;
  });

  const rename = useSubmit(async (form) => {
    const result = await callApi(
      `/admin/categories/${editing}`,
      { name: String(form.get("name") ?? "") },
      "PATCH",
    );
    if (!result.ok) return result.message;
    setEditing(null);
    await router.invalidate();
    return null;
  });

  const remove = async (category: CategoryRow) => {
    const result = await callApi(`/admin/categories/${category.id}`, undefined, "DELETE");
    setError(result.ok ? null : result.message);
    await router.invalidate();
  };

  return (
    <section aria-labelledby="categories-title" className="flex flex-col gap-4">
      <div className="flex flex-col gap-1">
        <h2 id="categories-title" className="m-0 text-xl leading-7 font-medium">
          Catégories
        </h2>
        <p className="m-0 text-sm leading-5 text-muted">
          Elles classent la bibliothèque des auditeurs. Un morceau peut en avoir plusieurs.
        </p>
      </div>

      <form
        key={addKey}
        method="post"
        onSubmit={add.onSubmit}
        className="flex flex-wrap items-end gap-3"
      >
        <Field className="min-w-[200px] flex-[1_1_260px]">
          <FieldLabel>Nouvelle catégorie</FieldLabel>
          <Input name="name" required maxLength={40} autoComplete="off" />
        </Field>
        <Button
          type="submit"
          focusableWhenDisabled
          disabled={add.pending}
          className={`${quietButton} h-[52px]`}
        >
          Ajouter
        </Button>
      </form>
      <FormAlert message={add.error ?? rename.error ?? error} />

      <ul aria-label="Liste des catégories" className="m-0 flex list-none flex-col p-0">
        {categories.map((category) => (
          <li
            key={category.id}
            className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 rounded-[10px] px-3 py-2 hover:bg-hover"
          >
            {editing === category.id ? (
              <form
                method="post"
                onSubmit={rename.onSubmit}
                className="flex flex-1 flex-wrap items-center gap-2"
              >
                <Input
                  name="name"
                  aria-label={`Nouveau nom de ${category.name}`}
                  defaultValue={category.name}
                  required
                  maxLength={40}
                  autoFocus
                  className="max-w-[320px]"
                />
                <Button type="submit" className="row-action" disabled={rename.pending}>
                  Enregistrer
                </Button>
                <Button type="button" className="row-action" onClick={() => setEditing(null)}>
                  Annuler
                </Button>
              </form>
            ) : (
              <>
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">{category.name}</span>
                  <span className="text-xs leading-4 text-muted">
                    {count(category.trackCount)}
                    {category.isAi ? " · suit la case « Généré par IA »" : ""}
                  </span>
                </span>
                {category.isAi ? null : (
                  <span className="-ml-3 flex gap-1 md:ml-0">
                    <Button className="row-action" onClick={() => setEditing(category.id)}>
                      Renommer
                    </Button>
                    <ConfirmAction
                      label="Supprimer"
                      title={`Supprimer la catégorie ${category.name} ?`}
                      description="Les morceaux restent dans la bibliothèque. Ils quittent seulement cette catégorie."
                      confirmLabel="Supprimer"
                      onConfirm={() => void remove(category)}
                    />
                  </span>
                )}
              </>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
