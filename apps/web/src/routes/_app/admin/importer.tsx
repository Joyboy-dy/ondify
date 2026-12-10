import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { z } from "zod";
import {
  BroomIcon,
  CheckIcon,
  LinkSimpleIcon,
  PencilSimpleIcon,
  TrashIcon,
  UploadSimpleIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldError, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import {
  AUDIO_FORMATS,
  FORMAT_NAMES,
  MAX_UPLOAD_BYTES,
  formatBytes,
  listQuerySchema,
  roomLeft,
  wasConverted,
  type ImportRow,
  type ImportsPage,
  type LinkImportResponse,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { ConfirmAction } from "@/components/confirm-action";
import { FormAlert } from "@/components/form-alert";
import { IconTip, iconButton } from "@/components/icon-tip";
import { Pager } from "@/components/list-tools";
import { primaryAction } from "@/components/primary-button";
import { quietButton } from "@/components/quiet-button";
import { UsageMeter } from "@/components/usage-meter";
import { libraryTab } from "@/features/listen/shelf";
import { uploadFile } from "@/features/admin/upload";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getImports } from "@/server/library.functions";

const MODES = ["lien", "fichiers"] as const;
type Mode = (typeof MODES)[number];

export const Route = createFileRoute("/_app/admin/importer")({
  // The way of importing lives in the address, so Back returns to the choice.
  validateSearch: z.object({
    mode: z.enum(MODES).optional().catch(undefined),
    page: listQuerySchema.shape.page,
  }),
  loaderDeps: ({ search }) => ({ page: search.page }),
  loader: ({ deps }) => getImports({ data: deps }),
  head: () => ({ meta: [{ title: "Importer · Admin · Ondify" }] }),
  component: ImportPage,
});

/** A file chosen in this tab, until the server has taken it (then it is an ImportRow). */
type LocalUpload = {
  key: string;
  file: File;
  state: "waiting" | "sending" | "duplicate" | "refused";
  percent: number;
  message: string;
  /** Refused for lack of room: the owner is offered to raise the quota. */
  full: boolean;
};

const ACCEPT = AUDIO_FORMATS.map((format) => `.${format}`);
const POLL_MS = 2000;

const formatName = (format: string) => format.toUpperCase();

/** "« Discovery » : 14 morceaux ajoutés. 2 morceaux étaient déjà là." */
function linkNotice({ title, rows, known, category }: LinkImportResponse): string {
  const list = !category
    ? ""
    : ` La catégorie « ${category.name} » est ${category.created ? "créée" : "à jour"}.`;
  if (rows.length === 0) return `Rien de nouveau dans « ${title} » : tout est déjà importé.${list}`;
  const added = rows.length === 1 ? "1 morceau ajouté" : `${rows.length} morceaux ajoutés`;
  const already =
    known === 0
      ? ""
      : known === 1
        ? " 1 morceau était déjà là."
        : ` ${known} morceaux étaient déjà là.`;
  return `« ${title} » : ${added}.${already}${list}`;
}

function formatText(row: ImportRow): string {
  if (row.sourceUrl && row.sourceBytes === 0) {
    return `Lien · ${new URL(row.sourceUrl).hostname.replace(/^www\./, "")}`;
  }
  const source = `${formatName(row.sourceFormat)} ${formatBytes(row.sourceBytes)}`;
  if (row.status !== "READY" || row.audioBytes === null) return source;
  if (row.audioFormat && wasConverted(row)) {
    return `${source} → ${formatName(row.audioFormat)} ${formatBytes(row.audioBytes)}`;
  }
  return `${source}, gardé tel quel`;
}

const never = () => () => {};
/** False while the server renders and the page hydrates: a clock time needs the browser's zone. */
const useInBrowser = () =>
  useSyncExternalStore(
    never,
    () => true,
    () => false,
  );

/** "Reprise vers 1 h 21.", once the browser can say it in its own time zone. */
function resumeText(retryAt: string | null, inBrowser: boolean): string {
  if (!retryAt || !inBrowser) return "Reprise bientôt.";
  const at = new Date(retryAt);
  return `Reprise vers ${at.getHours()} h ${String(at.getMinutes()).padStart(2, "0")}.`;
}

function stateText(
  row: ImportRow,
  inBrowser: boolean,
): { text: string; tone: string; percent: number | null } {
  if (row.status === "READY") {
    return { text: wasConverted(row) ? "Converti" : "Prêt", tone: "text-text-2", percent: null };
  }
  if (row.status === "FAILED") {
    return { text: row.error ?? "L'import a échoué.", tone: "text-danger", percent: null };
  }
  if (row.status === "DOWNLOADING") {
    if (row.progress > 0) {
      return {
        text: `Téléchargement · ${row.progress} %`,
        tone: "text-muted",
        percent: row.progress,
      };
    }
    // A platform that asks to wait: its note says why, until a download goes through again.
    const text = row.error
      ? `${row.error} ${resumeText(row.retryAt, inBrowser)}`
      : "En attente de téléchargement";
    return { text, tone: "text-muted", percent: null };
  }
  if (row.progress > 0) {
    return {
      text: `Conversion en AAC · ${row.progress} %`,
      tone: "text-muted",
      percent: row.progress,
    };
  }
  return { text: "En file d'attente", tone: "text-muted", percent: null };
}

function ProgressLine({ percent }: { percent: number }) {
  return (
    <span aria-hidden="true" className="block h-0.5 rounded-full bg-line">
      <span className="block h-0.5 rounded-full bg-text" style={{ width: `${percent}%` }} />
    </span>
  );
}

const rowGrid =
  "grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 rounded-[10px] px-3 py-2.5 hover:bg-hover md:min-h-16 md:grid-cols-[minmax(0,3fr)_minmax(0,2fr)_64px_40px] md:py-2";

const MODE_TEXTS: Record<Mode, { title: string; text: string; icon: typeof LinkSimpleIcon }> = {
  lien: {
    title: "Depuis un lien",
    text: "Colle le lien d'un morceau, d'un album ou d'une playlist : titre, artiste et pochette arrivent avec.",
    icon: LinkSimpleIcon,
  },
  fichiers: {
    title: "Depuis tes fichiers",
    text: "Dépose des fichiers audio. WAV et FLAC passent en AAC, sans différence à l'écoute.",
    icon: UploadSimpleIcon,
  },
};

/** The first step when both ways are open: pick one, then only its tools show. */
function ChooseMode() {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      {MODES.map((mode) => {
        const { title, text, icon: Icon } = MODE_TEXTS[mode];
        return (
          <Link
            key={mode}
            from={Route.fullPath}
            to="."
            search={{ mode }}
            className="flex flex-col gap-3 rounded-2xl border border-line bg-hover/40 p-5 text-text no-underline transition-colors hover:border-edge/40 hover:bg-hover"
          >
            <Icon size={28} aria-hidden="true" className="text-text-2" />
            <span className="flex flex-col gap-1">
              <span className="text-base leading-6 font-medium">{title}</span>
              <span className="text-sm leading-5 text-muted">{text}</span>
            </span>
          </Link>
        );
      })}
    </div>
  );
}

function LinkForm({ onImported }: { onImported: () => Promise<unknown> }) {
  // A new key empties the field once its tracks are on their way.
  const [key, setKey] = useState(0);
  const [notice, setNotice] = useState<LinkImportResponse | null>(null);
  const submit = useSubmit(async (form) => {
    setNotice(null);
    const result = await callApi<LinkImportResponse>("/admin/imports/link", {
      url: String(form.get("url") ?? ""),
    });
    if (!result.ok) return result.message;
    setNotice(result.data);
    setKey((value) => value + 1);
    await onImported();
    return null;
  });
  return (
    <form key={key} method="post" onSubmit={submit.onSubmit} className="flex flex-col gap-3">
      <div className="flex flex-wrap items-start gap-2">
        <Field name="url" className="min-w-0 flex-[1_1_320px] md:max-w-[640px]">
          <FieldLabel className="sr-only">
            Lien d'un morceau, d'un album ou d'une playlist
          </FieldLabel>
          <div className="flex h-12 items-center gap-2.5 rounded-xl border border-line bg-hover px-4 text-muted focus-within:outline-2 focus-within:outline-offset-2 focus-within:outline-[var(--focus)]">
            <LinkSimpleIcon size={20} aria-hidden="true" className="flex-none" />
            <Input
              type="url"
              inputMode="url"
              required
              autoComplete="off"
              autoFocus
              placeholder="Un lien Spotify, Deezer, YouTube, SoundCloud…"
              className="search-input min-w-0 flex-1 bg-transparent text-sm leading-5 text-text outline-none placeholder:text-muted"
            />
          </div>
          <FieldError match="valueMissing">Colle d'abord un lien.</FieldError>
          <FieldError match="typeMismatch">
            Une adresse complète, qui commence par https://
          </FieldError>
        </Field>
        <button
          type="submit"
          aria-disabled={submit.pending || undefined}
          className={`${primaryAction} !h-12 px-5`}
        >
          {submit.pending ? "Lecture du lien…" : "Importer"}
        </button>
      </div>
      <p className="m-0 text-sm leading-5 text-muted">
        Les morceaux sont publiés dès qu'ils sont prêts. Une playlist ou un album devient aussi une
        catégorie de la bibliothèque, avec sa pochette.
      </p>
      <FormAlert message={submit.error} />
      <p aria-live="polite" className="m-0 text-sm leading-5 text-text-2 empty:hidden">
        {notice && linkNotice(notice)}
        {notice?.category && (
          <>
            {" "}
            <Link
              to="/categories/$id"
              params={{ id: notice.category.id }}
              className="text-text underline underline-offset-2"
            >
              Ouvrir la catégorie
            </Link>
          </>
        )}
      </p>
    </form>
  );
}

function ImportPage() {
  const data = Route.useLoaderData();
  const { mode, page = 1 } = Route.useSearch();
  const navigate = Route.useNavigate();
  const { viewer } = Route.useRouteContext();
  const [list, setList] = useState(data);
  const [uploads, setUploads] = useState<LocalUpload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<LocalUpload[]>([]);
  const sending = useRef(false);
  const usageRef = useRef(data.usage);
  const { rows, usage, total, pageSize, failed } = list;
  const [sweeping, setSweeping] = useState(false);
  const inBrowser = useInBrowser();

  // Another page arrived from the loader: show it (React's way to reset state from a prop).
  const [shownData, setShownData] = useState(data);
  if (shownData !== data) {
    setShownData(data);
    setList(data);
  }
  useEffect(() => {
    usageRef.current = usage;
  }, [usage]);

  const refresh = useCallback(async () => {
    const result = await callApi<ImportsPage>(`/admin/imports${page > 1 ? `?page=${page}` : ""}`);
    if (!result.ok) return null;
    setList(result.data);
    return result.data.usage;
  }, [page]);

  const busy = uploads.some((u) => u.state === "waiting" || u.state === "sending");
  const converting = rows.some((r) => r.status === "PROCESSING" || r.status === "DOWNLOADING");
  useEffect(() => {
    if (!converting && !busy) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [converting, busy, refresh]);

  const update = (key: string, change: Partial<LocalUpload>) =>
    setUploads((current) => current.map((u) => (u.key === key ? { ...u, ...change } : u)));

  // One file at a time: the quota is checked against what the previous file really took.
  const sendNext = async () => {
    if (sending.current) return;
    sending.current = true;
    let current = usageRef.current;
    for (let next = queue.current.shift(); next; next = queue.current.shift()) {
      const { key, file } = next;
      if (current.usedBytes + file.size > current.quotaBytes) {
        update(key, { state: "refused", message: `Refusé : ${roomLeft(current)}`, full: true });
        continue;
      }
      update(key, { state: "sending", percent: 0 });
      const answer = await uploadFile(file, (percent) => update(key, { percent }));
      if (answer.kind === "refused") {
        update(key, {
          state: "refused",
          message: answer.message,
          full: answer.usage !== null,
        });
      } else if (answer.response.outcome === "accepted") {
        setUploads((uploaded) => uploaded.filter((u) => u.key !== key));
      } else {
        update(key, {
          state: "duplicate",
          message: `Déjà dans la bibliothèque : ${answer.response.title}`,
        });
      }
      current = (await refresh()) ?? current;
    }
    sending.current = false;
  };

  const add = (files: File[]) => {
    const added = files.map((file) => ({
      key: crypto.randomUUID(),
      file,
      state: "waiting" as const,
      percent: 0,
      message: "",
      full: false,
    }));
    queue.current.push(...added);
    setUploads((current) => [...added, ...current]);
    void sendNext();
  };

  const reject = (files: File[], reason: string) =>
    setUploads((current) => [
      ...files.map((file) => ({
        key: crypto.randomUUID(),
        file,
        state: "refused" as const,
        percent: 0,
        message: reason,
        full: false,
      })),
      ...current,
    ]);

  const dismiss = (key: string) => setUploads((current) => current.filter((u) => u.key !== key));

  const setAi = async (row: ImportRow, isAi: boolean) => {
    setList((current) => ({
      ...current,
      rows: current.rows.map((r) => (r.id === row.id ? { ...r, isAi } : r)),
    }));
    const result = await callApi(`/admin/tracks/${row.id}`, { isAi }, "PATCH");
    setError(result.ok ? null : result.message);
    if (!result.ok) await refresh();
  };

  const remove = async (row: ImportRow) => {
    const result = await callApi(`/admin/tracks/${row.id}`, undefined, "DELETE");
    setError(result.ok ? null : result.message);
    await refresh();
  };

  const sweep = async () => {
    const result = await callApi(`/admin/imports/failed`, undefined, "DELETE");
    setError(result.ok ? null : result.message);
    await refresh();
  };

  const isOwner = viewer.role === "superadmin";
  const free = Math.max(0, usage.quotaBytes - usage.usedBytes);
  // Without the downloader there is only one way: straight to the files.
  const chosen: Mode | undefined = data.linkImport ? mode : "fichiers";

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">Importer</h1>
          <p className="m-0 text-sm leading-5 text-muted">
            {data.linkImport
              ? "Ajoute des morceaux depuis un lien ou depuis tes fichiers."
              : "Ajoute des morceaux depuis tes fichiers."}{" "}
            Les doublons sont repérés avant l'import.
          </p>
        </div>
        <div className="flex w-full flex-col gap-2 tabular-nums md:max-w-[300px]">
          <div className="flex justify-between text-sm leading-5">
            <span>
              {formatBytes(usage.usedBytes)} sur {formatBytes(usage.quotaBytes)}
            </span>
            <span className="text-muted">{formatBytes(free)} libres</span>
          </div>
          <UsageMeter usage={usage} />
        </div>
      </div>

      {chosen === undefined ? (
        <ChooseMode />
      ) : (
        <div className="flex flex-col gap-4">
          {data.linkImport ? (
            <nav aria-label="Façon d'importer" className="rail fade-x">
              <div className="flex w-max gap-6 pt-1 pb-2.5">
                {MODES.map((value) => (
                  <Link
                    key={value}
                    from={Route.fullPath}
                    to="."
                    search={(prev) => ({ ...prev, mode: value })}
                    activeOptions={{ exact: true }}
                    aria-current={chosen === value ? "page" : undefined}
                    className={libraryTab}
                  >
                    {MODE_TEXTS[value].title}
                  </Link>
                ))}
              </div>
            </nav>
          ) : null}

          {chosen === "lien" ? (
            <LinkForm onImported={refresh} />
          ) : (
            <>
              <FileInput
                multiple
                accept={ACCEPT}
                maxSize={MAX_UPLOAD_BYTES}
                value={[]}
                onValueChange={(_value, details) => add(details.added)}
                onReject={(rejected) => {
                  const tooLarge = rejected.filter((r) => r.reasons.includes("file-too-large"));
                  const wrongType = rejected.filter((r) => !r.reasons.includes("file-too-large"));
                  reject(
                    tooLarge.map((r) => r.file),
                    `Refusé : plus de ${formatBytes(MAX_UPLOAD_BYTES)}, la taille maximale d'un import`,
                  );
                  reject(
                    wrongType.map((r) => r.file),
                    `Refusé : ce format n'est pas pris (${FORMAT_NAMES})`,
                  );
                }}
              >
                <FileInputDropzone className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-edge/50 bg-hover/40 px-6 py-10 text-center data-[drag-accept]:border-text data-[drag-accept]:bg-hover data-[drag-reject]:border-danger">
                  <UploadSimpleIcon size={32} aria-hidden="true" className="text-text-2" />
                  <p className="m-0 text-xl leading-7 font-medium">Dépose tes morceaux ici</p>
                  <p className="m-0 max-w-[520px] text-sm leading-5 text-muted">
                    WAV, FLAC, AIFF, OGG, Opus et WMA passent en AAC 256 kbit/s, sans différence à
                    l'écoute. MP3 et AAC restent tels quels : les convertir ferait perdre en qualité
                    sans gagner de place.
                  </p>
                  <FileInputTrigger className={`${quietButton} mt-2`}>
                    Choisir des fichiers
                  </FileInputTrigger>
                </FileInputDropzone>
              </FileInput>
              <p className="m-0 text-sm leading-5 text-muted">
                Un fichier envoyé reste invisible pour les auditeurs tant que sa fiche n'est pas
                enregistrée.
              </p>
            </>
          )}
        </div>
      )}

      <FormAlert message={error} />

      <section aria-labelledby="recent-imports" className="flex flex-col gap-2">
        <div className="flex min-h-10 items-center justify-between gap-4">
          <h2 id="recent-imports" className="m-0 text-xl leading-7 font-medium">
            Imports récents
          </h2>
          <div className="flex items-center gap-2">
            {total > 0 ? (
              <span className="text-sm leading-5 text-muted tabular-nums">
                {total === 1 ? "1 morceau" : `${total} morceaux`}
              </span>
            ) : null}
            {failed > 0 ? (
              <IconTip label="Effacer les imports échoués" onClick={() => setSweeping(true)}>
                <BroomIcon size={20} aria-hidden="true" />
              </IconTip>
            ) : null}
          </div>
        </div>
        <ConfirmAction
          open={sweeping}
          onOpenChange={setSweeping}
          title="Effacer les imports échoués ?"
          description={
            failed === 1
              ? "Le morceau qui n'a pas pu être importé disparaît de la liste. Tu pourras l'importer de nouveau."
              : `Les ${failed} morceaux qui n'ont pas pu être importés disparaissent de la liste. Tu pourras les importer de nouveau.`
          }
          confirmLabel="Effacer"
          onConfirm={() => void sweep()}
        />
        {uploads.length === 0 && rows.length === 0 ? (
          <p className="m-0 px-3 text-sm leading-5 text-muted">
            Aucun morceau importé pour l'instant.
          </p>
        ) : null}
        <ul className="m-0 flex list-none flex-col p-0 tabular-nums">
          {uploads.map((upload) => (
            <li key={upload.key} className={rowGrid}>
              <span className="flex min-w-0 items-center gap-3">
                <span aria-hidden="true" className="size-10 flex-none rounded-md bg-hover" />
                <span className="flex min-w-0 flex-col">
                  <span className="truncate text-sm leading-5 font-medium">{upload.file.name}</span>
                  <span className="text-xs leading-4 text-muted">
                    {formatBytes(upload.file.size)}
                  </span>
                </span>
              </span>
              <span
                className={`col-span-2 flex flex-col gap-1.5 text-sm leading-5 md:col-span-1 ${
                  upload.state === "refused" ? "text-accent-text" : "text-muted"
                }`}
              >
                {upload.state === "waiting" ? "En attente d'envoi" : null}
                {upload.state === "sending" ? `Envoi · ${upload.percent} %` : null}
                {upload.state === "duplicate" || upload.state === "refused" ? upload.message : null}
                {upload.state === "sending" ? <ProgressLine percent={upload.percent} /> : null}
              </span>
              <span className="hidden md:block" />
              <span className="col-start-2 row-start-1 flex justify-end md:col-start-auto md:row-start-auto">
                {upload.state === "refused" && upload.full && isOwner ? (
                  <Link
                    to="/admin/stockage"
                    className="text-sm leading-5 whitespace-nowrap text-accent-text underline underline-offset-4"
                  >
                    Agrandir le quota
                  </Link>
                ) : upload.state === "duplicate" || upload.state === "refused" ? (
                  <IconTip label="Ignorer" onClick={() => dismiss(upload.key)}>
                    <XIcon size={18} aria-hidden="true" />
                  </IconTip>
                ) : null}
              </span>
            </li>
          ))}
          {rows.map((row) => {
            const state = stateText(row, inBrowser);
            return (
              <li key={row.id} className={rowGrid}>
                <span className="flex min-w-0 items-center gap-3">
                  <Artwork
                    image={row.cover}
                    kind="cover"
                    seed={row.id}
                    className="size-10 flex-none !rounded-md"
                  />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate text-sm leading-5 font-medium">
                      {row.originalName}
                    </span>
                    <span className="truncate text-xs leading-4 text-muted">{formatText(row)}</span>
                  </span>
                </span>
                <span
                  className={`col-span-2 flex flex-col gap-1.5 text-sm leading-5 md:col-span-1 ${state.tone}`}
                >
                  {state.text}
                  {state.percent !== null ? <ProgressLine percent={state.percent} /> : null}
                </span>
                <span className="col-span-2 text-sm leading-5 md:col-span-1">
                  {row.status === "FAILED" ? null : (
                    <label className="inline-flex cursor-pointer items-center gap-2 text-text-2">
                      <Checkbox
                        checked={row.isAi}
                        onCheckedChange={(checked) => void setAi(row, checked === true)}
                      >
                        <CheckboxIndicator>
                          <CheckIcon size={12} weight="bold" aria-hidden="true" />
                        </CheckboxIndicator>
                      </Checkbox>
                      IA
                    </label>
                  )}
                </span>
                <span className="col-start-2 row-start-1 flex justify-end md:col-start-auto md:row-start-auto">
                  {row.status === "DOWNLOADING" ? (
                    <IconTip label="Annuler l'import" onClick={() => void remove(row)}>
                      <XIcon size={18} aria-hidden="true" />
                    </IconTip>
                  ) : row.status === "FAILED" ? (
                    <IconTip
                      label="Retirer"
                      onClick={() => void remove(row)}
                      className={`${iconButton} hover:!text-danger`}
                    >
                      <TrashIcon size={18} aria-hidden="true" />
                    </IconTip>
                  ) : row.status === "READY" ? (
                    <IconTip
                      label="Remplir la fiche"
                      render={<Link to="/admin/bibliotheque/$id" params={{ id: row.id }} />}
                    >
                      <PencilSimpleIcon size={18} aria-hidden="true" />
                    </IconTip>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
        <Pager
          page={list.page}
          total={total}
          pageSize={pageSize}
          label="Pages des imports"
          onPage={(next) => {
            void navigate({ search: (prev) => ({ ...prev, page: next === 1 ? undefined : next }) });
            window.scrollTo({ top: 0 });
          }}
        />
      </section>
    </>
  );
}
