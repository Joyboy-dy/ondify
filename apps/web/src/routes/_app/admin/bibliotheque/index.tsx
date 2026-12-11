import { useCallback, useState, type ReactNode } from "react";
import { Link, createFileRoute, useNavigate, useRouter } from "@tanstack/react-router";
import {
  CheckIcon,
  DotsThreeVerticalIcon,
  EyeIcon,
  EyeSlashIcon,
  FolderSimpleIcon,
  FunnelSimpleIcon,
  MinusIcon,
  PencilSimpleIcon,
  TagIcon,
  TrashIcon,
  UploadSimpleIcon,
} from "@phosphor-icons/react/ssr";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Menu, MenuContent, MenuItem, MenuSeparator, MenuTrigger } from "@ui-sdk/react/menu";
import { Popover, PopoverContent, PopoverTitle, PopoverTrigger } from "@ui-sdk/react/popover";
import { toast } from "@ui-sdk/react/toast";
import {
  LIBRARY_STATES,
  formatDuration,
  libraryQuerySchema,
  type BulkTracksInput,
  type BulkTracksResponse,
  type Choice,
  type LibraryPage as Page,
  type LibraryQuery,
  type LibraryRow,
  type LibrarySort,
  type LibraryState,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ConfirmAction } from "@/components/confirm-action";
import { IconTip, iconButton } from "@/components/icon-tip";
import { FilterSelect, ListSearch, Pager } from "@/components/list-tools";
import { menuContent, menuDanger, menuItem } from "@/components/menu-styles";
import { primaryAction } from "@/components/primary-button";
import { quietButton } from "@/components/quiet-button";
import { ChoiceDialog } from "@/features/admin/choice-dialog";
import { ChoicePicker } from "@/features/admin/choice-picker";
import { libraryTab } from "@/features/listen/shelf";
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
  equipe: "Équipe",
  "en-conversion": "En conversion",
};

const EMPTY: Record<LibraryState, string> = {
  tous: "Aucun morceau pour l'instant.",
  "a-remplir": "Toutes les fiches sont remplies.",
  visibles: "Aucun morceau visible pour l'instant.",
  equipe: "Aucun morceau réservé à l'équipe.",
  "en-conversion": "Aucune conversion en cours.",
};

const SORT_ITEMS: { value: LibrarySort; label: string }[] = [
  { value: "recents", label: "Les plus récents" },
  { value: "titre", label: "Par titre" },
  { value: "duree", label: "Par durée" },
];

function stateOf(track: LibraryRow): { text: string; tone: string } {
  if (track.status !== "READY") return { text: "Conversion en cours", tone: "text-muted" };
  if (track.hidden) return { text: "Équipe seulement", tone: "text-muted" };
  if (!track.published) return { text: "Fiche à remplir", tone: "text-accent-text" };
  return { text: "Visible", tone: "text-text-2" };
}

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);
const tracks = (n: number) => plural(n, "1 morceau", `${n} morceaux`);

/** What the list shows, without its order and page: what "every track" means for an action. */
type LibraryFilter = NonNullable<BulkTracksInput["filter"]>;

/** The tracks an action reaches: some on this page, or every track the filters select. */
type Target = { ids: string[] } | { all: LibraryFilter };

/** The question asked before acting, and on what; `name` reads in its title. */
type Ask = { what: "category" | "genre" | "delete" | null; target: Target; name: string };

type Selection = { key: string; ids: ReadonlySet<string>; all: boolean };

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

function PickerField({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-xs leading-4 font-medium text-text-2">{label}</span>
      {children}
    </div>
  );
}

/** Genre, category, artist and lyrics in one place, so the toolbar stays a single line. */
function FiltersButton({
  filters,
  active,
  paroles,
  change,
  clear,
}: {
  filters: Page["filters"];
  active: number;
  paroles: LibraryQuery["paroles"];
  change: (next: Partial<LibraryQuery>) => void;
  clear: () => void;
}) {
  return (
    <Popover>
      <PopoverTrigger className={quietButton}>
        <FunnelSimpleIcon size={18} aria-hidden="true" />
        Filtres
        {active > 0 ? <span className="text-muted tabular-nums">· {active}</span> : null}
      </PopoverTrigger>
      <PopoverContent
        align="start"
        sideOffset={8}
        className="glass z-40 flex w-[min(320px,calc(100vw-24px))] flex-col gap-4 rounded-xl p-4 shadow-[0_16px_48px_rgb(0_0_0/0.35)]"
      >
        <PopoverTitle className="m-0 text-sm leading-5 font-medium">
          Filtrer les morceaux
        </PopoverTitle>
        <PickerField label="Genre">
          <ChoicePicker
            kind="genres"
            label="Genre"
            none="Tous les genres"
            placeholder="Tous les genres"
            value={filters.genre}
            onChange={(choice) => change({ genre: choice?.id })}
          />
        </PickerField>
        <PickerField label="Catégorie">
          <ChoicePicker
            kind="categories"
            label="Catégorie"
            none="Toutes les catégories"
            placeholder="Toutes les catégories"
            value={filters.category}
            onChange={(choice) => change({ categorie: choice?.id })}
          />
        </PickerField>
        <PickerField label="Artiste">
          <ChoicePicker
            kind="artists"
            label="Artiste"
            none="Tous les artistes"
            placeholder="Tous les artistes"
            value={filters.artist}
            onChange={(choice) => change({ artiste: choice?.id })}
          />
        </PickerField>
        <label className="inline-flex cursor-pointer items-center gap-2.5 text-sm leading-5 text-text-2">
          <PickBox
            checked={paroles === "sans"}
            onChange={(checked) => change({ paroles: checked ? "sans" : undefined })}
          />
          Seulement les morceaux sans paroles
        </label>
        {active > 0 ? (
          <button
            type="button"
            onClick={clear}
            className="self-start border-0 bg-transparent p-0 text-sm leading-5 text-text-2 underline underline-offset-4 hover:text-text"
          >
            Effacer les filtres
          </button>
        ) : null}
      </PopoverContent>
    </Popover>
  );
}

/** One line saying what the list is narrowed to, so a filter is never forgotten. */
function ActiveFilters({
  filters,
  query,
  clear,
}: {
  filters: Page["filters"];
  query: LibraryQuery;
  clear: () => void;
}) {
  const parts: ReactNode[] = [];
  const gone = "supprimé";
  if (query.genre) parts.push(`genre ${filters.genre?.name ?? gone}`);
  if (query.categorie) parts.push(`catégorie ${filters.category?.name ?? "supprimée"}`);
  if (query.artiste) {
    parts.push(
      filters.artist ? (
        <>
          artiste{" "}
          <Link
            to="/admin/artistes/$id"
            params={{ id: filters.artist.id }}
            className="text-text underline-offset-4 hover:underline"
          >
            {filters.artist.name}
          </Link>
        </>
      ) : (
        `artiste ${gone}`
      ),
    );
  }
  if (query.paroles) parts.push("sans paroles");
  if (parts.length === 0) return null;
  return (
    <p className="m-0 flex flex-wrap items-baseline gap-x-3 gap-y-1 text-sm leading-5 text-muted">
      <span>
        Filtré par{" "}
        {parts.map((part, index) => (
          <span key={index} className="text-text-2">
            {index > 0 ? " · " : null}
            {part}
          </span>
        ))}
      </span>
      <button
        type="button"
        onClick={clear}
        className="border-0 bg-transparent p-0 text-text-2 underline underline-offset-4 hover:text-text"
      >
        Effacer
      </button>
    </p>
  );
}

/** The ⋮ of one row: the same actions as the selection bar, for this track alone. */
function RowMenu({
  track,
  busy,
  onShow,
  onHide,
  onAsk,
}: {
  track: LibraryRow;
  busy: boolean;
  onShow: () => void;
  onHide: () => void;
  onAsk: (what: NonNullable<Ask["what"]>) => void;
}) {
  return (
    <Menu>
      <IconTip label="Plus d'options" render={<MenuTrigger />} className={`${iconButton} mr-1`}>
        <DotsThreeVerticalIcon size={20} weight="bold" aria-hidden="true" />
      </IconTip>
      <MenuContent align="end" className={menuContent}>
        <MenuItem
          render={<Link to="/admin/bibliotheque/$id" params={{ id: track.id }} />}
          className={menuItem}
        >
          <PencilSimpleIcon size={18} aria-hidden="true" />
          {track.published || track.hidden ? "Modifier la fiche" : "Remplir la fiche"}
        </MenuItem>
        {track.published ? (
          <MenuItem disabled={busy} onSelect={onHide} className={menuItem}>
            <EyeSlashIcon size={18} aria-hidden="true" />
            Réserver à l'équipe
          </MenuItem>
        ) : track.hidden ? (
          <MenuItem disabled={busy} onSelect={onShow} className={menuItem}>
            <EyeIcon size={18} aria-hidden="true" />
            Rendre visible
          </MenuItem>
        ) : null}
        <MenuItem disabled={busy} onSelect={() => onAsk("category")} className={menuItem}>
          <FolderSimpleIcon size={18} aria-hidden="true" />
          Ranger dans…
        </MenuItem>
        <MenuItem disabled={busy} onSelect={() => onAsk("genre")} className={menuItem}>
          <TagIcon size={18} aria-hidden="true" />
          Donner un genre…
        </MenuItem>
        <MenuSeparator className="my-1 h-px flex-none bg-line" />
        <MenuItem disabled={busy} onSelect={() => onAsk("delete")} className={menuDanger}>
          <TrashIcon size={18} aria-hidden="true" />
          Supprimer
        </MenuItem>
      </MenuContent>
    </Menu>
  );
}

function LibraryPage() {
  const { rows, total, page, pageSize, counts, filters } = Route.useLoaderData();
  const query = Route.useSearch();
  const { q = "", etat = "tous", tri = "recents", genre, categorie, artiste, paroles } = query;
  const navigate = useNavigate({ from: Route.fullPath });
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [ask, setAsk] = useState<Ask>({ what: null, target: { ids: [] }, name: "" });

  const filter: LibraryFilter = { q: q || undefined, etat, genre, categorie, artiste, paroles };
  const key = JSON.stringify(filter);
  const [selection, setSelection] = useState<Selection>({ key, ids: new Set(), all: false });
  // Another search, filter or tab starts with nothing chosen, Back and Forward included.
  const chosen = selection.key === key ? selection : { key, ids: new Set<string>(), all: false };
  const choose = (ids: Iterable<string>, all = false) =>
    setSelection({ key, ids: new Set(ids), all });

  // Defaults leave the address, and a new search or filter starts again at page 1.
  const change = useCallback(
    (next: Partial<LibraryQuery>, replace = false) =>
      void navigate({ search: (prev) => ({ ...prev, ...next, page: undefined }), replace }),
    [navigate],
  );
  // Typing replaces the address: Back leaves the list instead of undoing letter after letter.
  const search = useCallback((text: string) => change({ q: text || undefined }, true), [change]);
  const clearFilters = () =>
    change({ genre: undefined, categorie: undefined, artiste: undefined, paroles: undefined });
  const goTo = (next: number) => {
    if (!chosen.all) choose([]);
    void navigate({ search: (prev) => ({ ...prev, page: next === 1 ? undefined : next }) });
    window.scrollTo({ top: 0 });
  };

  const picked = chosen.all
    ? rows.map((row) => row.id)
    : rows.filter((row) => chosen.ids.has(row.id)).map((row) => row.id);
  const pickedCount = chosen.all ? total : picked.length;
  const wholePage = rows.length > 0 && picked.length === rows.length;
  const selected: Target = chosen.all ? { all: filter } : { ids: picked };
  const narrowed = [genre, categorie, artiste, paroles].filter(Boolean).length;

  const run = async (
    action: BulkTracksInput["action"],
    target: Target,
    say: (done: BulkTracksResponse) => string,
  ) => {
    setBusy(true);
    const result = await callApi<BulkTracksResponse>(
      "/admin/tracks/bulk",
      "ids" in target
        ? { ids: target.ids, action }
        : { filter: target.all, expected: total, action },
    );
    setBusy(false);
    if (!result.ok) return void toast(result.message);
    toast(say(result.data));
    choose([]);
    await router.invalidate();
  };

  const show = (target: Target) =>
    run({ type: "show" }, target, ({ changed, skipped }) => {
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
  const hide = (target: Target) =>
    run({ type: "hide" }, target, ({ changed }) =>
      changed
        ? `${tracks(changed)} ${plural(changed, "réservé", "réservés")} à l'équipe : les auditeurs ne ${plural(changed, "le", "les")} voient plus.`
        : "Ces morceaux n'étaient pas visibles.",
    );
  const file = (target: Target, category: Choice) =>
    run(
      { type: "category", categoryId: category.id },
      target,
      ({ changed }) =>
        `${tracks(changed)} ${plural(changed, "rangé", "rangés")} dans « ${category.name} ».`,
    );
  const giveGenre = (target: Target, chosenGenre: Choice | null) =>
    run({ type: "genre", genreId: chosenGenre?.id ?? null }, target, ({ changed }) =>
      chosenGenre
        ? `Genre « ${chosenGenre.name} » donné à ${tracks(changed)}.`
        : `Genre retiré de ${tracks(changed)}.`,
    );
  const remove = (target: Target) =>
    run({ type: "delete" }, target, ({ changed, skipped }) => {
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

  const askAbout = (what: NonNullable<Ask["what"]>, target: Target, name: string) =>
    setAsk({ what, target, name });
  const askSelected = (what: NonNullable<Ask["what"]>) =>
    askAbout(what, selected, tracks(pickedCount));
  const closeAsk = (open: boolean) => !open && setAsk((prev) => ({ ...prev, what: null }));

  return (
    <>
      <div className="flex flex-col gap-1">
        <div className="flex items-center justify-between gap-4">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">Bibliothèque</h1>
          <Link to="/admin/importer" className={primaryAction}>
            <UploadSimpleIcon size={18} aria-hidden="true" />
            Importer
          </Link>
        </div>
        <p className="m-0 text-sm leading-5 text-muted">
          Un morceau devient visible pour les auditeurs dès que sa fiche est enregistrée.
        </p>
      </div>

      <div className="flex flex-col gap-4">
        <nav aria-label="Afficher" className="rail fade-x">
          <div className="flex w-max gap-6 pt-1 pb-2.5">
            {LIBRARY_STATES.map((state) => (
              <Link
                key={state}
                from={Route.fullPath}
                to="."
                search={(prev) => ({
                  ...prev,
                  etat: state === "tous" ? undefined : state,
                  page: undefined,
                })}
                // The router marks only an exact match; a searched or later page is still the tab.
                activeOptions={{ exact: true }}
                aria-current={etat === state ? "page" : undefined}
                className={libraryTab}
              >
                {STATE_LABELS[state]}
                <span className="ml-1.5 font-normal text-muted tabular-nums">{counts[state]}</span>
              </Link>
            ))}
          </div>
        </nav>

        <div className="flex flex-wrap items-center gap-2">
          <ListSearch
            value={q}
            label="Chercher un morceau"
            placeholder="Un titre, un artiste"
            onSearch={search}
            size="w-full sm:w-auto sm:max-w-[360px] sm:min-w-[220px] sm:flex-1"
          />
          <FiltersButton
            filters={filters}
            active={narrowed}
            paroles={paroles}
            change={change}
            clear={clearFilters}
          />
          <FilterSelect
            label="Trier"
            value={tri}
            items={SORT_ITEMS}
            onChange={(value) => change({ tri: value === "recents" ? undefined : value })}
          />
        </div>

        <ActiveFilters filters={filters} query={query} clear={clearFilters} />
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
            <div className="sticky top-0 z-10 flex min-h-12 flex-wrap items-center gap-x-3 gap-y-1 bg-bg py-1">
              <label className="inline-flex h-10 cursor-pointer items-center pr-1 text-sm leading-5 text-text-2">
                <span className="flex w-10 justify-center">
                  <PickBox
                    checked={wholePage ? true : picked.length > 0 ? "indeterminate" : false}
                    label="Choisir les morceaux de la page"
                    onChange={(checked) => choose(checked ? rows.map((row) => row.id) : [])}
                  />
                </span>
                {pickedCount > 0
                  ? `${tracks(pickedCount)} ${plural(pickedCount, "choisi", "choisis")}`
                  : "Tout choisir"}
              </label>
              {wholePage && !chosen.all && total > rows.length ? (
                <button
                  type="button"
                  onClick={() => choose([], true)}
                  className="border-0 bg-transparent p-0 text-sm leading-5 text-text-2 underline underline-offset-4 hover:text-text"
                >
                  Choisir les {total} morceaux
                </button>
              ) : null}
              {pickedCount > 0 ? (
                <div
                  role="group"
                  aria-label="Actions sur les morceaux choisis"
                  className="flex flex-wrap items-center gap-1 lg:ml-auto"
                >
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={() => !busy && void show(selected)}
                    className="row-action"
                  >
                    Rendre visibles
                  </button>
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={() => !busy && void hide(selected)}
                    className="row-action"
                  >
                    Réserver à l'équipe
                  </button>
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={() => !busy && askSelected("category")}
                    className="row-action"
                  >
                    Ranger dans…
                  </button>
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={() => !busy && askSelected("genre")}
                    className="row-action"
                  >
                    Donner un genre…
                  </button>
                  <button
                    type="button"
                    aria-disabled={busy || undefined}
                    onClick={() => !busy && askSelected("delete")}
                    className="row-action text-danger"
                  >
                    Supprimer
                  </button>
                </div>
              ) : (
                <span className="ml-auto text-sm leading-5 text-muted tabular-nums">
                  {tracks(total)}
                </span>
              )}
            </div>

            <ul className="m-0 flex list-none flex-col p-0">
              {rows.map((track) => {
                const state = stateOf(track);
                const isChosen = chosen.all || chosen.ids.has(track.id);
                const one: Target = { ids: [track.id] };
                return (
                  <li
                    key={track.id}
                    className={`flex items-center rounded-[10px] hover:bg-hover ${isChosen ? "bg-selected" : ""}`}
                  >
                    <label className="flex w-10 flex-none cursor-pointer items-center justify-center self-stretch">
                      <PickBox
                        checked={isChosen}
                        label={`Choisir ${track.title}`}
                        onChange={(checked) => {
                          const next = new Set(chosen.all ? rows.map((row) => row.id) : picked);
                          if (checked) next.add(track.id);
                          else next.delete(track.id);
                          choose(next);
                        }}
                      />
                    </label>
                    <Link
                      to="/admin/bibliotheque/$id"
                      params={{ id: track.id }}
                      className="grid min-w-0 flex-1 grid-cols-[48px_minmax(0,1fr)_auto] items-center gap-x-4 py-2 pr-2 text-text no-underline md:grid-cols-[48px_minmax(0,2fr)_minmax(0,1.4fr)_56px_140px]"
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
                    <RowMenu
                      track={track}
                      busy={busy}
                      onShow={() => void show(one)}
                      onHide={() => void hide(one)}
                      onAsk={(what) => askAbout(what, one, `« ${track.title} »`)}
                    />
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

      <ChoiceDialog
        open={ask.what === "category"}
        onOpenChange={closeAsk}
        title={`Ranger ${ask.name}`}
        description="La catégorie choisie s'ajoute aux autres : aucune n'est retirée."
        kind="categories"
        label="Catégorie"
        placeholder="Choisir une catégorie"
        confirmLabel="Ranger"
        onConfirm={(choice) => choice && void file(ask.target, choice)}
      />
      <ChoiceDialog
        open={ask.what === "genre"}
        onOpenChange={closeAsk}
        title={`Donner un genre à ${ask.name}`}
        description="Le genre choisi remplace l'actuel."
        kind="genres"
        label="Genre"
        placeholder="Choisir un genre"
        confirmLabel="Donner ce genre"
        clearLabel="Retirer le genre"
        onConfirm={(choice) => void giveGenre(ask.target, choice)}
      />
      <ConfirmAction
        open={ask.what === "delete"}
        onOpenChange={closeAsk}
        title={`Supprimer ${ask.name} ?`}
        description="Les fichiers, les pochettes importées et les paroles sont effacés pour de bon. Les auditeurs ne pourront plus les écouter, même hors ligne."
        confirmLabel="Supprimer"
        onConfirm={() => void remove(ask.target)}
      />
    </>
  );
}
