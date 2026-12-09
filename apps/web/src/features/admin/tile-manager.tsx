import { useState } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { ArrowDownIcon, ArrowUpIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { searchFold, type ImageView } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ConfirmAction } from "@/components/confirm-action";
import { FormAlert } from "@/components/form-alert";
import { ListSearch } from "@/components/list-tools";
import { quietButton } from "@/components/quiet-button";
import { ImagePicker } from "@/features/admin/image-picker";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";

export type Tile = {
  id: string;
  name: string;
  trackCount: number;
  cover: ImageView | null;
  /** Why the name is fixed (the AI category), or nothing. */
  locked?: string;
};

/** What differs between Admin · Catégories and Admin · Genres. */
export type TileTexts = {
  title: string;
  intro: string;
  newLabel: string;
  listLabel: string;
  searchLabel: string;
  deleteTitle: (name: string) => string;
  deleteDescription: string;
};

const count = (n: number) => (n === 0 ? "Aucun morceau" : n === 1 ? "1 morceau" : `${n} morceaux`);

/**
 * The list of categories or genres: add, rename, delete, choose a cover, and for genres the
 * order of the tiles. `kind` is the API path under /admin.
 */
export function TileManager({
  kind,
  tiles,
  texts,
  ordered = false,
}: {
  kind: "categories" | "genres";
  tiles: Tile[];
  texts: TileTexts;
  ordered?: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  // A new key empties the "new" form once the tile exists.
  const [addKey, setAddKey] = useState(0);
  const refresh = () => void router.invalidate();
  // Filtered here: a few dozen tiles at most. The arrows hide meanwhile, the order is the whole list's.
  const [query, setQuery] = useState("");
  const wanted = searchFold(query);
  const shown = wanted ? tiles.filter((tile) => searchFold(tile.name).includes(wanted)) : tiles;

  const add = useSubmit(async (form) => {
    const result = await callApi(`/admin/${kind}`, { name: String(form.get("name") ?? "") });
    if (!result.ok) return result.message;
    setAddKey((key) => key + 1);
    await router.invalidate();
    return null;
  });

  const act = async (path: string, body?: unknown, method?: "POST" | "DELETE") => {
    const result = await callApi(path, body, method);
    setError(result.ok ? null : result.message);
    await router.invalidate();
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">{texts.title}</h1>
        <p className="m-0 max-w-[640px] text-sm leading-5 text-muted">{texts.intro}</p>
      </div>

      <form
        key={addKey}
        method="post"
        onSubmit={add.onSubmit}
        className="flex flex-wrap items-end gap-3"
      >
        <Field className="min-w-[200px] flex-[1_1_260px] md:max-w-[420px]">
          <FieldLabel>{texts.newLabel}</FieldLabel>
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

      {tiles.length > 8 ? (
        <ListSearch
          value={query}
          label={texts.searchLabel}
          placeholder="Un nom"
          onSearch={setQuery}
        />
      ) : null}
      {wanted && shown.length === 0 ? (
        <p className="m-0 px-3 text-sm leading-5 text-muted">
          Aucun nom ne correspond à « {query} ».
        </p>
      ) : null}

      <ul aria-label={texts.listLabel} className="m-0 flex list-none flex-col p-0">
        {shown.map((tile, index) => (
          <li
            key={tile.id}
            className="flex min-h-16 flex-wrap items-center gap-x-3 gap-y-1 rounded-[10px] px-3 py-2 hover:bg-hover md:gap-x-4"
          >
            <Artwork
              image={tile.cover}
              kind="cover"
              seed={tile.id}
              className="size-12 flex-none !rounded-md"
            />
            {editing === tile.id ? (
              <RenameForm
                path={`/admin/${kind}/${tile.id}`}
                name={tile.name}
                onDone={() => setEditing(null)}
                onRenamed={() => router.invalidate()}
              />
            ) : (
              <>
                <span className="flex min-w-0 flex-[1_1_120px] flex-col">
                  <span className="truncate text-sm leading-5 font-medium">{tile.name}</span>
                  <span className="text-xs leading-4 text-muted">
                    {count(tile.trackCount)}
                    {tile.locked ? ` · ${tile.locked}` : ""}
                  </span>
                </span>
                {/* On a phone the actions go under the name, the arrows stay beside it. */}
                <span className="flex flex-wrap gap-1 max-md:order-last max-md:-ml-3 max-md:w-full">
                  {tile.trackCount > 0 ? (
                    <Link
                      to="/admin/bibliotheque"
                      search={kind === "genres" ? { genre: tile.id } : { categorie: tile.id }}
                      aria-label={`Voir les morceaux de ${tile.name}`}
                      className="row-action inline-flex items-center no-underline"
                    >
                      Morceaux
                    </Link>
                  ) : null}
                  <ImagePicker
                    label="Image"
                    title={`Image de ${tile.name}`}
                    description="Des images trouvées sur Deezer pour ce nom, ou la tienne. Sans image, la tuile montre les pochettes de ses morceaux."
                    fields={[{ name: "name", label: "Nom", value: tile.name }]}
                    path={`/admin/${kind}/${tile.id}/cover`}
                    triggerClassName="row-action"
                    ariaLabel={`Image de ${tile.name}`}
                    removable={
                      tile.cover
                        ? { label: "Revenir aux pochettes", onRemoved: refresh }
                        : undefined
                    }
                    onChanged={refresh}
                  />
                  {tile.locked ? null : (
                    <>
                      <Button
                        className="row-action"
                        aria-label={`Renommer ${tile.name}`}
                        onClick={() => setEditing(tile.id)}
                      >
                        Renommer
                      </Button>
                      <ConfirmAction
                        label="Supprimer"
                        ariaLabel={`Supprimer ${tile.name}`}
                        title={texts.deleteTitle(tile.name)}
                        description={texts.deleteDescription}
                        confirmLabel="Supprimer"
                        onConfirm={() => void act(`/admin/${kind}/${tile.id}`, undefined, "DELETE")}
                      />
                    </>
                  )}
                </span>
                {ordered && !wanted && (
                  <span className="flex">
                    <Button
                      className="row-action"
                      aria-label={`Monter ${tile.name}`}
                      focusableWhenDisabled
                      disabled={index === 0}
                      onClick={() =>
                        void act(`/admin/${kind}/${tile.id}/move`, { direction: "up" })
                      }
                    >
                      <ArrowUpIcon size={16} aria-hidden="true" />
                    </Button>
                    <Button
                      className="row-action"
                      aria-label={`Descendre ${tile.name}`}
                      focusableWhenDisabled
                      disabled={index === tiles.length - 1}
                      onClick={() =>
                        void act(`/admin/${kind}/${tile.id}/move`, { direction: "down" })
                      }
                    >
                      <ArrowDownIcon size={16} aria-hidden="true" />
                    </Button>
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
  path,
  name: current,
  onDone,
  onRenamed,
}: {
  path: string;
  name: string;
  onDone: () => void;
  onRenamed: () => Promise<void>;
}) {
  const [name, setName] = useState(current);
  const changed = name.trim() !== "" && name.trim() !== current;
  const rename = useSubmit(async () => {
    const result = await callApi(path, { name }, "PATCH");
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
          aria-label={`Nouveau nom de ${current}`}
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
