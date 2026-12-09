import { useState } from "react";
import { createFileRoute, useRouter } from "@tanstack/react-router";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import type { CategoryRow } from "@ondify/shared";
import { ConfirmAction } from "@/components/confirm-action";
import { FormAlert } from "@/components/form-alert";
import { quietButton } from "@/components/quiet-button";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getCategories } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/categories")({
  loader: () => getCategories(),
  head: () => ({ meta: [{ title: "Catégories · Admin · Ondify" }] }),
  component: CategoriesPage,
});

const count = (n: number) => (n === 0 ? "Aucun morceau" : n === 1 ? "1 morceau" : `${n} morceaux`);

function CategoriesPage() {
  const categories = Route.useLoaderData();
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

  const remove = async (category: CategoryRow) => {
    const result = await callApi(`/admin/categories/${category.id}`, undefined, "DELETE");
    setError(result.ok ? null : result.message);
    await router.invalidate();
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Catégories</h1>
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
        <Field className="min-w-[200px] flex-[1_1_260px] md:max-w-[420px]">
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
      <FormAlert message={add.error ?? error} />

      <ul aria-label="Liste des catégories" className="m-0 flex list-none flex-col p-0">
        {categories.map((category) => (
          <li
            key={category.id}
            className="flex min-h-14 flex-wrap items-center gap-x-6 gap-y-1 rounded-[10px] px-3 py-2 hover:bg-hover"
          >
            {editing === category.id ? (
              <RenameForm
                category={category}
                onDone={() => setEditing(null)}
                onRenamed={() => router.invalidate()}
              />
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
    </>
  );
}

/** Enregistrer stays off until the name really changes. */
function RenameForm({
  category,
  onDone,
  onRenamed,
}: {
  category: CategoryRow;
  onDone: () => void;
  onRenamed: () => Promise<void>;
}) {
  const [name, setName] = useState(category.name);
  const changed = name.trim() !== "" && name.trim() !== category.name;
  const rename = useSubmit(async () => {
    const result = await callApi(`/admin/categories/${category.id}`, { name }, "PATCH");
    if (!result.ok) return result.message;
    await onRenamed();
    onDone();
    return null;
  });

  return (
    <form
      method="post"
      onSubmit={(event) => {
        if (changed) void rename.onSubmit(event);
        else event.preventDefault();
      }}
      className="flex flex-1 flex-col gap-2"
    >
      <span className="flex flex-wrap items-center gap-2">
        <Input
          name="name"
          aria-label={`Nouveau nom de ${category.name}`}
          value={name}
          onValueChange={(value: string) => setName(value)}
          onKeyDown={(event) => {
            if (event.key === "Escape") onDone();
          }}
          required
          maxLength={40}
          autoFocus
          className="max-w-[320px]"
        />
        <Button
          type="submit"
          className="row-action"
          focusableWhenDisabled
          disabled={!changed || rename.pending}
        >
          Enregistrer
        </Button>
        <Button type="button" className="row-action" onClick={onDone}>
          Annuler
        </Button>
      </span>
      <FormAlert message={rename.error} />
    </form>
  );
}
