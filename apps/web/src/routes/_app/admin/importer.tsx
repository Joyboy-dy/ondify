import { useCallback, useEffect, useRef, useState } from "react";
import { Link, createFileRoute } from "@tanstack/react-router";
import { CheckIcon, UploadSimpleIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { Checkbox, CheckboxIndicator } from "@ui-sdk/react/checkbox";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Input } from "@ui-sdk/react/input";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import {
  AUDIO_FORMATS,
  FORMAT_NAMES,
  MAX_UPLOAD_BYTES,
  formatBytes,
  roomLeft,
  wasConverted,
  type ImportRow,
  type ImportsPage,
  type LinkImportResponse,
} from "@ondify/shared";
import { FormAlert } from "@/components/form-alert";
import { UsageMeter } from "@/components/usage-meter";
import { uploadFile } from "@/features/admin/upload";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";
import { getImports } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/importer")({
  loader: () => getImports(),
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
function linkNotice({ title, rows, known }: LinkImportResponse): string {
  if (rows.length === 0) return `Rien de nouveau dans « ${title} » : tout est déjà importé.`;
  const added = rows.length === 1 ? "1 morceau ajouté" : `${rows.length} morceaux ajoutés`;
  const already =
    known === 0
      ? ""
      : known === 1
        ? " 1 morceau était déjà là."
        : ` ${known} morceaux étaient déjà là.`;
  return `« ${title} » : ${added}.${already}`;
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

function stateText(row: ImportRow): { text: string; tone: string; percent: number | null } {
  if (row.status === "READY") {
    return { text: wasConverted(row) ? "Converti" : "Prêt", tone: "", percent: null };
  }
  if (row.status === "FAILED") {
    return { text: row.error ?? "L'import a échoué.", tone: "text-danger", percent: null };
  }
  if (row.status === "DOWNLOADING") {
    return row.progress > 0
      ? { text: `Téléchargement · ${row.progress} %`, tone: "text-muted", percent: row.progress }
      : { text: "En attente de téléchargement", tone: "text-muted", percent: null };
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
  "grid grid-cols-[minmax(0,1fr)_auto] gap-x-5 gap-y-1 px-3 py-3 md:min-h-16 md:grid-cols-[minmax(0,2.2fr)_minmax(0,1.8fr)_minmax(0,2.2fr)_96px_120px] md:items-center md:py-2";
const quietButton =
  "h-9 rounded-[10px] border border-edge/40 bg-transparent px-3.5 text-sm font-medium text-text hover:bg-hover";

function ImportPage() {
  const initial = Route.useLoaderData();
  const { viewer } = Route.useRouteContext();
  const [rows, setRows] = useState(initial.rows);
  const [usage, setUsage] = useState(initial.usage);
  const [uploads, setUploads] = useState<LocalUpload[]>([]);
  const [error, setError] = useState<string | null>(null);
  const queue = useRef<LocalUpload[]>([]);
  const sending = useRef(false);
  const usageRef = useRef(usage);
  useEffect(() => {
    usageRef.current = usage;
  }, [usage]);

  const refresh = useCallback(async () => {
    const result = await callApi<ImportsPage>("/admin/imports");
    if (!result.ok) return null;
    setRows(result.data.rows);
    setUsage(result.data.usage);
    return result.data.usage;
  }, []);

  const busy = uploads.some((u) => u.state === "waiting" || u.state === "sending");
  const converting = rows.some((r) => r.status === "PROCESSING" || r.status === "DOWNLOADING");
  useEffect(() => {
    if (!converting && !busy) return;
    const timer = setInterval(refresh, POLL_MS);
    return () => clearInterval(timer);
  }, [converting, busy, refresh]);

  const update = (key: string, change: Partial<LocalUpload>) =>
    setUploads((list) => list.map((u) => (u.key === key ? { ...u, ...change } : u)));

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
        setUploads((list) => list.filter((u) => u.key !== key));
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
    setUploads((list) => [...added, ...list]);
    void sendNext();
  };

  const reject = (files: File[], reason: string) =>
    setUploads((list) => [
      ...files.map((file) => ({
        key: crypto.randomUUID(),
        file,
        state: "refused" as const,
        percent: 0,
        message: reason,
        full: false,
      })),
      ...list,
    ]);

  const dismiss = (key: string) => setUploads((list) => list.filter((u) => u.key !== key));

  const setAi = async (row: ImportRow, isAi: boolean) => {
    setRows((list) => list.map((r) => (r.id === row.id ? { ...r, isAi } : r)));
    const result = await callApi(`/admin/tracks/${row.id}`, { isAi }, "PATCH");
    setError(result.ok ? null : result.message);
    if (!result.ok) await refresh();
  };

  const remove = async (row: ImportRow) => {
    const result = await callApi(`/admin/tracks/${row.id}`, undefined, "DELETE");
    setError(result.ok ? null : result.message);
    await refresh();
  };

  // A new key empties the link field once its tracks are on their way.
  const [linkKey, setLinkKey] = useState(0);
  const [notice, setNotice] = useState<string | null>(null);
  const importLink = useSubmit(async (form) => {
    setNotice(null);
    const result = await callApi<LinkImportResponse>("/admin/imports/link", {
      url: String(form.get("url") ?? ""),
    });
    if (!result.ok) return result.message;
    setNotice(linkNotice(result.data));
    setLinkKey((key) => key + 1);
    await refresh();
    return null;
  });

  const isOwner = viewer.role === "superadmin";
  const free = Math.max(0, usage.quotaBytes - usage.usedBytes);

  return (
    <>
      <div className="flex flex-wrap items-end justify-between gap-x-10 gap-y-4">
        <div className="flex flex-col gap-1">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">Importer</h1>
          <p className="m-0 text-sm leading-5 text-muted">
            {initial.linkImport ? "Un lien ou des fichiers" : "Plusieurs fichiers à la fois"}. Les
            doublons sont repérés avant l'import.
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

      {initial.linkImport ? (
        <form
          key={linkKey}
          method="post"
          onSubmit={importLink.onSubmit}
          className="flex flex-col gap-3"
        >
          <div className="flex flex-wrap items-start gap-3">
            <Field className="min-w-[220px] flex-[1_1_320px] md:max-w-[640px]">
              <FieldLabel>Lien d'un morceau, d'un album ou d'une playlist</FieldLabel>
              <Input name="url" type="url" inputMode="url" required autoComplete="off" />
              <FieldDescription>
                Spotify, Deezer, Apple Music, YouTube, SoundCloud, Bandcamp… Les morceaux arrivent
                avec leur titre, leur artiste et leur pochette, et sont publiés dès qu'ils sont
                prêts. Tout reste modifiable sur leur fiche.
              </FieldDescription>
            </Field>
            <Button
              type="submit"
              focusableWhenDisabled
              disabled={importLink.pending}
              className={`${quietButton} h-[52px] md:mt-6`}
            >
              {importLink.pending ? "Lecture du lien…" : "Importer"}
            </Button>
          </div>
          <FormAlert message={importLink.error} />
          <p aria-live="polite" className="m-0 text-sm leading-5 text-text-2 empty:hidden">
            {notice}
          </p>
        </form>
      ) : null}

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
            WAV, FLAC, AIFF, OGG, Opus et WMA passent en AAC 256 kbit/s, sans différence à l'écoute.
            MP3 et AAC restent tels quels : les convertir ferait perdre en qualité sans gagner de
            place.
          </p>
          <FileInputTrigger className={`mt-2 h-10 px-4 ${quietButton}`}>
            Choisir des fichiers
          </FileInputTrigger>
        </FileInputDropzone>
      </FileInput>

      <FormAlert message={error} />

      <section aria-label="Fichiers déposés" className="flex flex-col">
        <div
          aria-hidden="true"
          className="hidden h-8 grid-cols-[minmax(0,2.2fr)_minmax(0,1.8fr)_minmax(0,2.2fr)_96px_120px] items-center gap-x-5 px-3 text-xs leading-4 text-muted md:grid"
        >
          <span>Fichier</span>
          <span>Format</span>
          <span>État</span>
          <span>Catégorie</span>
          <span />
        </div>
        {uploads.length === 0 && rows.length === 0 ? (
          <p className="m-0 border-t border-line px-3 py-4 text-sm leading-5 text-muted">
            Aucun morceau importé pour l'instant.
          </p>
        ) : null}
        <ul className="m-0 flex list-none flex-col p-0">
          {uploads.map((upload) => (
            <li key={upload.key} className={`${rowGrid} border-t border-line tabular-nums`}>
              <span className="col-span-2 text-sm leading-5 font-medium [overflow-wrap:anywhere] md:col-span-1">
                {upload.file.name}
              </span>
              <span className="col-span-2 text-sm leading-5 text-muted md:col-span-1">
                {formatBytes(upload.file.size)}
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
              <span className="col-span-2 flex md:col-span-1 md:justify-end">
                {upload.state === "refused" && upload.full && isOwner ? (
                  <Link
                    to="/admin/stockage"
                    className="text-sm leading-5 text-accent-text underline underline-offset-4"
                  >
                    Agrandir le quota
                  </Link>
                ) : upload.state === "duplicate" || upload.state === "refused" ? (
                  <Button type="button" className={quietButton} onClick={() => dismiss(upload.key)}>
                    Ignorer
                  </Button>
                ) : null}
              </span>
            </li>
          ))}
          {rows.map((row) => {
            const state = stateText(row);
            return (
              <li key={row.id} className={`${rowGrid} border-t border-line tabular-nums`}>
                <span className="col-span-2 text-sm leading-5 font-medium [overflow-wrap:anywhere] md:col-span-1">
                  {row.originalName}
                </span>
                <span className="col-span-2 text-sm leading-5 text-muted md:col-span-1">
                  {formatText(row)}
                </span>
                <span
                  className={`col-span-2 flex flex-col gap-1.5 text-sm leading-5 md:col-span-1 ${state.tone}`}
                >
                  {state.text}
                  {state.percent !== null ? <ProgressLine percent={state.percent} /> : null}
                </span>
                <span className="text-sm leading-5">
                  {row.status === "FAILED" ? null : (
                    <label className="inline-flex items-center gap-2">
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
                <span className="flex md:justify-end">
                  {row.status === "DOWNLOADING" ? (
                    <Button
                      type="button"
                      aria-label={`Annuler ${row.originalName}`}
                      className={quietButton}
                      onClick={() => remove(row)}
                    >
                      Annuler
                    </Button>
                  ) : row.status === "FAILED" ? (
                    <Button type="button" className={quietButton} onClick={() => remove(row)}>
                      Retirer
                    </Button>
                  ) : row.status === "READY" ? (
                    <Link
                      to="/admin/bibliotheque/$id"
                      params={{ id: row.id }}
                      aria-label={`Décrire ${row.originalName}`}
                      className={`inline-flex items-center no-underline ${quietButton}`}
                    >
                      Décrire
                    </Link>
                  ) : null}
                </span>
              </li>
            );
          })}
        </ul>
      </section>

      <p className="m-0 text-sm leading-5 text-muted">
        Un fichier envoyé reste invisible pour les auditeurs tant que sa fiche n'est pas
        enregistrée.
        {initial.linkImport ? " Un morceau importé par lien est publié dès qu'il est prêt." : null}
      </p>
    </>
  );
}
