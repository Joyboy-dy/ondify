import { useCallback, useState } from "react";
import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import { CheckIcon, MinusIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Menu, MenuContent, MenuItem, MenuTrigger } from "@ui-sdk/react/menu";
import {
  SegmentedControl,
  SegmentedControlIndicator,
  SegmentedControlItem,
} from "@ui-sdk/react/segmented-control";
import {
  LIBRARY_STATES,
  formatDuration,
  libraryQuerySchema,
  type BulkTracksInput,
  type BulkTracksResponse,
  type LibraryQuery,
  type LibraryRow,
  type LibrarySort,
  type LibraryState,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ConfirmAction } from "@/components/confirm-action";
import { FilterSelect, ListSearch, Pager } from "@/components/list-tools";
import { callApi } from "@/lib/api";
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
  masques: "Masqués",
  "en-conversion": "En conversion",
};

const EMPTY: Record<LibraryState, string> = {
  tous: "Aucun morceau pour l'instant.",
  "a-remplir": "Toutes les fiches sont remplies.",
  visibles: "Aucun morceau visible pour l'instant.",
  masques: "Aucun morceau masqué.",
  "en-conversion": "Aucune conversion en cours.",
};

const SORT_ITEMS: { value: LibrarySort; label: string }[] = [
  { value: "recents", label: "Les plus récents" },
  { value: "titre", label: "Par titre" },
  { value: "duree", label: "Par durée" },
];

const ALL = "tous";

function stateOf(track: LibraryRow): { text: string; tone: string } {
  if (track.status !== "READY") return { text: "Conversion en cours", tone: "text-muted" };
  if (track.hidden) return { text: "Masqué", tone: "text-muted" };
  if (!track.published) return { text: "Fiche à remplir", tone: "text-accent-text" };
  return { text: "Visible", tone: "text-text-2" };
}

const isState = (value: string): value is LibraryState =>
  LIBRARY_STATES.some((state) => state === value);

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const tracks = (n: number) => plural(n, "1 morceau", `${n} morceaux`);

const menuItem =
  "flex h-10 flex-none items-center rounded-lg px-3 text-sm leading-5 text-text outline-none data-highlighted:bg-hover";
const menuContent =
  "glass z-40 flex max-h-[min(360px,var(--available-height))] min-w-56 flex-col overflow-y-auto rounded-xl p-1.5 shadow-[0_16px_48px_rgb(0_0_0/0.35)]";

function PickBox({
  checked,
  label,
  onChange,
}: {
  checked: boolean | "indeterminate";
  label?: string;
  onChange: (checked: boolean) => void;
}) {
  return (
    <Checkbox
      checked={checked}
      aria-label={label}
      onCheckedChange={(next) => onChange(next === true)}
    >
      <CheckboxIndicator>
        {(state) =>
          state.indeterminate ? (
            <MinusIcon size={12} weight="bold" aria-hidden="true" />
          ) : (
            <CheckIcon size={12} weight="bold" aria-hidden="true" />
          )
        }
      </CheckboxIndicator>
    </Checkbox>
  );
}

function LibraryPage() {
  const { rows, total, page, pageSize, counts, filters } = Route.useLoaderData();
  const {
    q = "",
    etat = "tous",
    tri = "recents",
    genre,
    categorie,
    artiste,
    paroles,
  } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const [chosen, setChosen] = useState<ReadonlySet<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // A new search or filter starts again at page 1 with nothing chosen; defaults leave the address.
  const change = useCallback(
    (next: Partial<LibraryQuery>) => {
      setChosen(new Set());
      setNotice(null);
      void navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }) });
    },
    [navigate],
  );
  const search = useCallback((query: string) => change({ q: query || undefined }), [change]);
  const goTo = (next: number) => {
    setChosen(new Set());
    void navigate({ search: (prev) => ({ ...prev, page: next === 1 ? undefined : next }) });
    window.scrollTo({ top: 0 });
  };

  const picked = rows.filter((row) => chosen.has(row.id)).map((row) => row.id);
  const narrowed = Boolean(genre || categorie || artiste || paroles);

  const run = async (
    action: BulkTracksInput["action"],
    say: (done: BulkTracksResponse) => string,
  ) => {
    setBusy(true);
    const result = await callApi<BulkTracksResponse>("/admin/tracks/bulk", {
      ids: picked,
      action,
    });
    setBusy(false);
    setNotice(result.ok ? say(result.data) : result.message);
    if (result.ok) await router.invalidate();
  };

  const show = () =>
    run({ type: "show" }, ({ changed, skipped }) => {
      const shown = changed
        ? `${tracks(changed)} ${plural(changed, "est visible", "sont visibles")}.`
        : "";
      const waiting = skipped
        ? plural(
            skipped,
            "Une fiche est encore à remplir : ouvre le morceau pour choisir sa licence.",
            `${skipped} fiches sont encore à remplir : ouvre chaque morceau pour choisir sa licence.`,
          )
        : "";
      return `${shown} ${waiting}`.trim() || "Ces morceaux étaient déjà visibles.";
    });
  const hide = () =>
    run({ type: "hide" }, ({ changed }) =>
      changed
        ? `${tracks(changed)} ${plural(changed, "masqué", "masqués")} : les auditeurs ne ${plural(changed, "le", "les")} voient plus.`
        : "Ces morceaux n'étaient pas visibles.",
    );
  const file = (id: string, name: string) =>
    run(
      { type: "category", categoryId: id },
      ({ changed }) => `${tracks(changed)} ${plural(changed, "rangé", "rangés")} dans « ${name} ».`,
    );
  const giveGenre = (id: string | null, name: string) =>
    run({ type: "genre", genreId: id }, ({ changed }) =>
      id ? `Genre « ${name} » donné à ${tracks(changed)}.` : `Genre retiré de ${tracks(changed)}.`,
    );
  const remove = () =>
    run({ type: "delete" }, ({ changed, skipped }) => {
      const gone = `${tracks(changed)} ${plural(changed, "supprimé", "supprimés")}.`;
      const arriving = skipped
        ? plural(
            skipped,
            " Un morceau encore en cours d'envoi a été gardé.",
            ` ${skipped} morceaux encore en cours d'envoi ont été gardés.`,
          )
        : "";
      return gone + arriving;
    });

  const allChosen = rows.length > 0 && picked.length === rows.length;
  const genreItems = [
    { value: ALL, label: "Tous les genres" },
    ...filters.genres.map((item) => ({ value: item.id, label: item.name })),
  ];
  const categoryItems = [
    { value: ALL, label: "Toutes les catégories" },
    ...filters.categories.map((item) => ({ value: item.id, label: item.name })),
  ];

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Bibliothèque</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          Un morceau devient visible pour les auditeurs dès que sa fiche est enregistrée.
        </p>
      </div>

      <div className="flex flex-col gap-3">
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
                if (value && isState(value)) change({ etat: value === "tous" ? undefined : value });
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

        <div className="flex flex-wrap items-center gap-2">
          {filters.genres.length > 0 ? (
            <FilterSelect
              label="Genre"
              value={genre && filters.genres.some((item) => item.id === genre) ? genre : ALL}
              items={genreItems}
              onChange={(value) => change({ genre: value === ALL ? undefined : value })}
            />
          ) : null}
          {filters.categories.length > 0 ? (
            <FilterSelect
              label="Catégorie"
              value={
                categorie && filters.categories.some((item) => item.id === categorie)
                  ? categorie
                  : ALL
              }
              items={categoryItems}
              onChange={(value) => change({ categorie: value === ALL ? undefined : value })}
            />
          ) : null}
          <FilterSelect
            label="Trier"
            value={tri}
            items={SORT_ITEMS}
            onChange={(value) => change({ tri: value === "recents" ? undefined : value })}
          />
          <label className="inline-flex h-10 cursor-pointer items-center gap-2.5 px-2 text-sm leading-5 text-text-2">
            <PickBox
              checked={paroles === "sans"}
              label="Sans paroles"
              onChange={(checked) => change({ paroles: checked ? "sans" : undefined })}
            />
            Sans paroles
          </label>
        </div>

        {artiste ? (
          <p className="m-0 text-sm leading-5 text-text-2">
            {filters.artist ? (
              <>
                Morceaux de{" "}
                <Link
                  to="/admin/artistes/$id"
                  params={{ id: filters.artist.id }}
                  className="font-medium text-text underline-offset-4 hover:underline"
                >
                  {filters.artist.name}
                </Link>
              </>
            ) : (
              "Cet artiste n'existe plus."
            )}{" "}
            ·{" "}
            <button
              type="button"
              onClick={() => change({ artiste: undefined })}
              className="border-0 bg-transparent p-0 text-text-2 underline underline-offset-4 hover:text-text"
            >
              Voir tous les artistes
            </button>
          </p>
        ) : null}
      </div>

      <section aria-label="Morceaux" className="flex flex-col gap-2">
        {rows.length === 0 ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">
            {q ? (
              `Aucun morceau ne correspond à « ${q} ».`
            ) : narrowed ? (
              "Aucun morceau ne correspond à ces filtres."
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
          <>
            {/* Stays in view while the list scrolls, so the chosen tracks can be acted on from anywhere. */}
            <div className="sticky top-0 z-10 flex min-h-10 flex-wrap items-center gap-x-3 gap-y-1 bg-bg py-1">
              <label className="inline-flex h-10 cursor-pointer items-center pr-2 text-sm leading-5 text-text-2">
                <span className="flex w-10 justify-center">
                  <PickBox
                    checked={allChosen ? true : picked.length > 0 ? "indeterminate" : false}
                    label="Tout choisir"
                    onChange={(checked) =>
                      setChosen(new Set(checked ? rows.map((row) => row.id) : []))
                    }
                  />
                </span>
                {picked.length > 0
                  ? `${tracks(picked.length)} ${plural(picked.length, "choisi", "choisis")}`
                  : "Tout choisir"}
              </label>
              {picked.length > 0 ? (
                <div
                  role="group"
                  aria-label="Actions sur les morceaux choisis"
                  className="flex flex-wrap items-center gap-1"
                >
                  <Button
                    type="button"
                    focusableWhenDisabled
                    disabled={busy}
                    onClick={show}
                    className="row-action"
                  >
                    Rendre visibles
                  </Button>
                  <Button
                    type="button"
                    focusableWhenDisabled
                    disabled={busy}
                    onClick={hide}
                    className="row-action"
                  >
                    Masquer
                  </Button>
                  {filters.categories.length > 0 ? (
                    <Menu>
                      <MenuTrigger disabled={busy} className="row-action">
                        Ranger dans…
                      </MenuTrigger>
                      <MenuContent className={menuContent}>
                        {filters.categories.map((item) => (
                          <MenuItem
                            key={item.id}
                            onSelect={() => void file(item.id, item.name)}
                            className={menuItem}
                          >
                            {item.name}
                          </MenuItem>
                        ))}
                      </MenuContent>
                    </Menu>
                  ) : null}
                  {filters.genres.length > 0 ? (
                    <Menu>
                      <MenuTrigger disabled={busy} className="row-action">
                        Donner un genre…
                      </MenuTrigger>
                      <MenuContent className={menuContent}>
                        {filters.genres.map((item) => (
                          <MenuItem
                            key={item.id}
                            onSelect={() => void giveGenre(item.id, item.name)}
                            className={menuItem}
                          >
                            {item.name}
                          </MenuItem>
                        ))}
                        <MenuItem
                          onSelect={() => void giveGenre(null, "")}
                          className={`${menuItem} text-text-2`}
                        >
                          Retirer le genre
                        </MenuItem>
                      </MenuContent>
                    </Menu>
                  ) : null}
                  <ConfirmAction
                    label="Supprimer"
                    title={`Supprimer ${tracks(picked.length)} ?`}
                    description="Les fichiers, les pochettes importées et les paroles sont effacés pour de bon. Les auditeurs ne pourront plus les écouter, même hors ligne."
                    confirmLabel="Supprimer"
                    onConfirm={() => void remove()}
                  />
                </div>
              ) : null}
            </div>
            <p aria-live="polite" className="m-0 px-3 text-sm leading-5 text-text-2 empty:hidden">
              {notice}
            </p>

            <ul className="m-0 flex list-none flex-col p-0">
              {rows.map((track) => {
                const state = stateOf(track);
                const isChosen = chosen.has(track.id);
                return (
                  <li
                    key={track.id}
                    className={`flex items-center rounded-[10px] hover:bg-hover ${isChosen ? "bg-selected" : ""}`}
                  >
                    <label className="flex w-10 flex-none cursor-pointer items-center justify-center self-stretch">
                      <PickBox
                        checked={isChosen}
                        label={`Choisir ${track.title}`}
                        onChange={(checked) =>
                          setChosen((prev) => {
                            const next = new Set(prev);
                            if (checked) next.add(track.id);
                            else next.delete(track.id);
                            return next;
                          })
                        }
                      />
                    </label>
                    <Link
                      to="/admin/bibliotheque/$id"
                      params={{ id: track.id }}
                      className="grid min-w-0 flex-1 grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-4 py-2 pr-3 text-text no-underline md:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.4fr)_56px_150px]"
                    >
                      <Artwork
                        image={track.cover}
                        kind="cover"
                        seed={track.id}
                        className="size-12 rounded-lg"
                      />
                      <span className="flex min-w-0 flex-col">
                        <span className="truncate text-sm leading-5 font-medium">
                          {track.title}
                        </span>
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
          </>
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
