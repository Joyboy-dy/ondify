import { useState } from "react";
import { Link, createFileRoute, useNavigate } from "@tanstack/react-router";
import { CaretDownIcon, CheckIcon, PlusIcon, QuotesIcon, XIcon } from "@phosphor-icons/react/ssr";
import {
  Combobox,
  ComboboxChip,
  ComboboxChipRemove,
  ComboboxChips,
  ComboboxClear,
  ComboboxContent,
  ComboboxCreate,
  ComboboxEmpty,
  ComboboxInput,
  ComboboxItem,
  ComboboxItemIndicator,
  ComboboxList,
  ComboboxValue,
} from "@ui-sdk/react/combobox";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import {
  Select,
  SelectContent,
  SelectItem,
  SelectItemIndicator,
  SelectTrigger,
  SelectValue,
} from "@ui-sdk/react/select";
import { Switch, SwitchThumb } from "@ui-sdk/react/switch";
import { toast } from "@ui-sdk/react/toast";
import {
  LICENSES,
  formatDuration,
  licenseLabels,
  nameKey,
  type ArtistOption,
  type BulkTracksResponse,
  type CategoryRow,
  type GenreOption,
  type ImageView,
  type License,
  type TrackSheet,
  type TrackSheetInput,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { FormAlert } from "@/components/form-alert";
import { quietButton } from "@/components/quiet-button";
import { ImagePicker } from "@/features/admin/image-picker";
import { SheetGone, SheetHeader } from "@/features/admin/sheet-header";
import { PlayToggle } from "@/features/player/play-toggle";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getTrackSheet } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/bibliotheque/$id")({
  loader: ({ params }) => getTrackSheet({ data: params.id }),
  head: ({ loaderData }) => ({
    meta: [{ title: `${loaderData?.track.title ?? "Morceau"} · Admin · Ondify` }],
  }),
  component: TrackSheetPage,
});

const LICENSE_ITEMS = LICENSES.map((value) => ({ value, label: licenseLabels[value] }));

function fileLine(track: TrackSheet): string {
  const parts = [track.originalName];
  if (track.status !== "READY") parts.push("conversion en cours");
  else parts.push(track.converted ? "converti en AAC 256 kbit/s" : "gardé tel quel");
  if (track.durationMs !== null) parts.push(formatDuration(track.durationMs));
  return parts.join(" · ");
}

const LIST = { to: "/admin/bibliotheque", label: "Bibliothèque" } as const;

function TrackSheetPage() {
  const page = Route.useLoaderData();
  if (!page) {
    return (
      <SheetGone
        list={LIST}
        message="Ce morceau n'existe plus, ou le serveur ne répond pas. Retourne à la bibliothèque."
      />
    );
  }
  return <SheetForm key={page.track.id} {...page} />;
}

function SheetForm({
  track,
  artists: initialArtists,
  categories: initialCategories,
  genres,
}: {
  track: TrackSheet;
  artists: ArtistOption[];
  categories: CategoryRow[];
  genres: GenreOption[];
}) {
  const navigate = useNavigate();
  const [artists, setArtists] = useState(initialArtists);
  const [categories, setCategories] = useState(initialCategories);
  const [artistId, setArtistId] = useState<string | null>(track.artist?.id ?? null);
  const [categoryIds, setCategoryIds] = useState(track.categoryIds);
  const [genreId, setGenreId] = useState<string | null>(track.genreId);
  const [isAi, setIsAi] = useState(track.isAi);
  const [license, setLicense] = useState<License | null>(track.license);
  const [cover, setCover] = useState<ImageView | null>(track.cover);
  const [title, setTitle] = useState(track.title);
  const [error, setError] = useState<string | null>(null);

  const artistName = (id: string) => artists.find((a) => a.id === id)?.name ?? "";
  const categoryName = (id: string) => categories.find((c) => c.id === id)?.name ?? "";

  const remove = async () => {
    const result = await callApi<BulkTracksResponse>("/admin/tracks/bulk", {
      ids: [track.id],
      action: { type: "delete" },
    });
    if (!result.ok) return setError(result.message);
    if (result.data.skipped)
      return setError("Ce morceau est encore en cours d'envoi : réessaie dans un instant.");
    toast(`« ${track.title} » supprimé`);
    await navigate({ to: "/admin/bibliotheque" });
  };

  const createArtist = async (name: string) => {
    const result = await callApi<ArtistOption>("/admin/artists", { name });
    if (!result.ok) throw new Error(result.message);
    setArtists((list) =>
      list.some((a) => a.id === result.data.id)
        ? list
        : [...list, result.data].sort((a, b) => a.name.localeCompare(b.name, "fr")),
    );
    setArtistId(result.data.id);
  };

  const createCategory = async (name: string) => {
    // "calme" when "Calme" exists: the list offers to create it, but it is the same category.
    const existing = categories.find((c) => nameKey(c.name) === nameKey(name));
    if (existing) {
      setCategoryIds((list) => (list.includes(existing.id) ? list : [...list, existing.id]));
      return;
    }
    const result = await callApi<CategoryRow>("/admin/categories", { name });
    if (!result.ok) throw new Error(result.message);
    setCategories((list) => [...list, result.data]);
    setCategoryIds((list) => [...list, result.data.id]);
  };

  const save = useSubmit(async () => {
    if (!license) return "Choisis une licence.";
    const sheet: TrackSheetInput = { title, artistId, isAi, categoryIds, genreId, license };
    const result = await callApi(`/admin/tracks/${track.id}/sheet`, sheet, "PUT");
    if (!result.ok) return result.message;
    await navigate({ to: "/admin/bibliotheque" });
    return null;
  });

  const changed =
    title !== track.title ||
    artistId !== (track.artist?.id ?? null) ||
    isAi !== track.isAi ||
    license !== track.license ||
    genreId !== track.genreId ||
    categoryIds.length !== track.categoryIds.length ||
    categoryIds.some((id) => !track.categoryIds.includes(id));
  // Saving a sheet still to fill in is what publishes it: that one can always be saved.
  const canSave = changed || !track.published;

  const tagArtist = track.tags.artist?.trim();
  const tagGenre = !genreId ? track.tags.genre?.trim() : undefined;
  const genreItems = [
    { value: "", label: "Aucun genre" },
    ...genres.map((genre) => ({ value: genre.id, label: genre.name })),
  ];
  const suggestArtist = tagArtist && !artistId ? tagArtist : null;

  return (
    <>
      <SheetHeader
        list={LIST}
        form="track-sheet"
        pending={save.pending}
        canSave={canSave}
        label={track.published ? "Enregistrer" : "Publier"}
        remove={{
          label: "Supprimer le morceau",
          title: `Supprimer « ${track.title} » ?`,
          description:
            "Le fichier, la pochette importée et les paroles sont effacés pour de bon. Les auditeurs ne pourront plus l'écouter, même hors ligne.",
          onConfirm: () => void remove(),
        }}
      />

      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium [overflow-wrap:anywhere]">
          {title.trim() || track.title}
        </h1>
        <p className="m-0 text-sm leading-5 text-muted tabular-nums [overflow-wrap:anywhere]">
          {fileLine(track)}
        </p>
      </div>

      <FormAlert message={save.error ?? error} />

      <div className="flex flex-wrap items-start gap-10">
        <div className="flex w-full max-w-[240px] flex-col gap-3">
          <div className="relative">
            <Artwork image={cover} kind="cover" seed={track.id} className="aspect-square w-full" />
            {track.status === "READY" && track.durationMs !== null ? (
              <PlayToggle
                className="absolute right-3 bottom-3"
                track={{
                  id: track.id,
                  title: track.title,
                  artist: track.artist,
                  cover,
                  durationMs: track.durationMs,
                  isAi: track.isAi,
                  team: !track.published,
                }}
                source={{ label: "la fiche du morceau", href: `/admin/bibliotheque/${track.id}` }}
              />
            ) : null}
          </div>
          <ImagePicker
            label="Changer la pochette"
            title="Pochette"
            description="Les pochettes viennent de Deezer et de MusicBrainz (Cover Art Archive). Tu peux aussi envoyer la tienne."
            fields={[
              { name: "title", label: "Titre ou album", value: title },
              {
                name: "artist",
                label: "Artiste",
                value: artistId ? artistName(artistId) : (tagArtist ?? ""),
              },
            ]}
            path={`/admin/tracks/${track.id}/cover`}
            onChanged={(image) => {
              setCover(image);
              setError(null);
            }}
          />
          {track.status === "READY" ? (
            <Link
              to="/admin/bibliotheque/$id/paroles"
              params={{ id: track.id }}
              className={`${quietButton} no-underline`}
            >
              <QuotesIcon size={18} aria-hidden="true" />
              {track.lyrics.lines === 0
                ? "Ajouter les paroles"
                : track.lyrics.timed
                  ? "Paroles calées"
                  : "Caler les paroles"}
            </Link>
          ) : null}
          {cover?.credit ? (
            <p className="m-0 text-xs leading-4 text-muted [overflow-wrap:anywhere]">
              {cover.credit}
            </p>
          ) : null}
        </div>

        <form
          id="track-sheet"
          method="post"
          onSubmit={(event) => {
            if (canSave) void save.onSubmit(event);
            else event.preventDefault();
          }}
          className="grid min-w-0 flex-[1_1_420px] grid-cols-1 gap-x-6 gap-y-5 md:grid-cols-2"
        >
          <Field name="title">
            <FieldLabel>Titre</FieldLabel>
            <Input
              value={title}
              onChange={(event) => setTitle(event.currentTarget.value)}
              required
              maxLength={200}
              autoComplete="off"
            />
            <FieldError match="valueMissing">Donne un titre au morceau.</FieldError>
          </Field>

          <Field>
            <FieldLabel>Artiste</FieldLabel>
            <Combobox value={artistId} onValueChange={setArtistId} itemToLabel={artistName}>
              <div className="relative">
                <ComboboxInput placeholder="Choisir ou créer un artiste" />
                <ComboboxClear aria-label="Retirer l'artiste">
                  <XIcon size={16} aria-hidden="true" />
                </ComboboxClear>
              </div>
              <ComboboxContent>
                <ComboboxEmpty>Aucun artiste à ce nom.</ComboboxEmpty>
                <ComboboxList>
                  {artists.map((artist) => (
                    <ComboboxItem key={artist.id} value={artist.id} label={artist.name}>
                      {artist.name}
                      <ComboboxItemIndicator>
                        <CheckIcon size={16} aria-hidden="true" />
                      </ComboboxItemIndicator>
                    </ComboboxItem>
                  ))}
                  <CreateOption noun="l'artiste" onCreate={createArtist} />
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
            {suggestArtist ? (
              <button
                type="button"
                onClick={() =>
                  void createArtist(suggestArtist).catch((e: Error) => setError(e.message))
                }
                className="self-start border-0 bg-transparent p-0 text-left text-sm leading-5 text-muted underline underline-offset-4 hover:text-text"
              >
                Utiliser « {suggestArtist} », lu dans le fichier
              </button>
            ) : null}
          </Field>

          <div className="grid grid-cols-[44px_minmax(0,1fr)] items-center gap-x-4 rounded-xl border border-line bg-surface p-4 md:col-span-2">
            <Switch
              id="track-ai"
              checked={isAi}
              onCheckedChange={(checked) => setIsAi(checked)}
              aria-describedby="track-ai-hint"
            >
              <SwitchThumb />
            </Switch>
            <span className="flex flex-col">
              <label htmlFor="track-ai" className="text-base leading-6 font-medium">
                Généré par IA
              </label>
              <span id="track-ai-hint" className="text-sm leading-5 text-muted">
                Le morceau rejoint la catégorie IA.
              </span>
            </span>
          </div>

          <Field>
            <FieldLabel>Catégories</FieldLabel>
            <Combobox
              multiple
              value={categoryIds}
              onValueChange={setCategoryIds}
              itemToLabel={categoryName}
            >
              <ComboboxChips>
                <ComboboxValue>
                  {(state) =>
                    (state.value as string[]).map((id, index) => (
                      <ComboboxChip key={id} value={id}>
                        {state.labels[index]}
                        <ComboboxChipRemove aria-label={`Retirer ${state.labels[index]}`}>
                          <XIcon size={12} aria-hidden="true" />
                        </ComboboxChipRemove>
                      </ComboboxChip>
                    ))
                  }
                </ComboboxValue>
                <ComboboxInput
                  placeholder={categoryIds.length === 0 ? "Ajouter une catégorie" : ""}
                />
              </ComboboxChips>
              <ComboboxContent>
                <ComboboxEmpty>Aucune catégorie à ce nom.</ComboboxEmpty>
                <ComboboxList>
                  {categories.map((category) => (
                    <ComboboxItem key={category.id} value={category.id} label={category.name}>
                      {category.name}
                      <ComboboxItemIndicator>
                        <CheckIcon size={16} aria-hidden="true" />
                      </ComboboxItemIndicator>
                    </ComboboxItem>
                  ))}
                  <CreateOption noun="la catégorie" onCreate={createCategory} />
                </ComboboxList>
              </ComboboxContent>
            </Combobox>
          </Field>

          <Field name="genre">
            <FieldLabel>Genre</FieldLabel>
            <Select
              items={genreItems}
              value={genreId ?? ""}
              onValueChange={(value) =>
                setGenreId(typeof value === "string" && value ? value : null)
              }
              placeholder="Aucun genre"
            >
              <SelectTrigger aria-describedby={tagGenre ? "track-genre-hint" : undefined}>
                <SelectValue className="flex-1 truncate" />
                <CaretDownIcon size={16} aria-hidden="true" className="text-muted" />
              </SelectTrigger>
              <SelectContent>
                {genreItems.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                    <SelectItemIndicator>
                      <CheckIcon size={16} aria-hidden="true" />
                    </SelectItemIndicator>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            {tagGenre ? (
              <span id="track-genre-hint" className="text-sm leading-5 text-muted">
                Dans le fichier : « {tagGenre} ». Les genres se gèrent dans Admin · Genres.
              </span>
            ) : null}
          </Field>

          <Field name="license">
            <FieldLabel>Licence</FieldLabel>
            <Select
              items={LICENSE_ITEMS}
              value={license}
              onValueChange={(value) => setLicense(value as License | null)}
              placeholder="Choisir une licence"
              required
            >
              <SelectTrigger>
                <SelectValue className="flex-1 truncate" />
                <CaretDownIcon size={16} aria-hidden="true" className="text-muted" />
              </SelectTrigger>
              <SelectContent>
                {LICENSE_ITEMS.map((item) => (
                  <SelectItem key={item.value} value={item.value}>
                    {item.label}
                    <SelectItemIndicator>
                      <CheckIcon size={16} aria-hidden="true" />
                    </SelectItemIndicator>
                  </SelectItem>
                ))}
              </SelectContent>
            </Select>
            <FieldError match="valueMissing">Choisis une licence.</FieldError>
          </Field>
        </form>
      </div>
    </>
  );
}

/** "Créer « Nuit claire »" at the end of a list, with the server's refusal under it. */
function CreateOption({
  noun,
  onCreate,
}: {
  noun: string;
  onCreate: (name: string) => Promise<void>;
}) {
  return (
    <ComboboxCreate onCreate={(query) => onCreate(query.trim())}>
      {(state) =>
        state.pending ? (
          `Création de ${noun}…`
        ) : (
          <>
            <PlusIcon size={16} aria-hidden="true" />
            <span className="flex flex-col">
              Créer « {state.query.trim()} »
              {state.error instanceof Error ? (
                <span className="text-xs leading-4 text-danger">{state.error.message}</span>
              ) : null}
            </span>
          </>
        )
      }
    </ComboboxCreate>
  );
}
