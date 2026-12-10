import { useState } from "react";
import { Link, createFileRoute, redirect } from "@tanstack/react-router";
import { DownloadSimpleIcon, PackageIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { FileInput, FileInputDropzone, FileInputTrigger } from "@ui-sdk/react/file-input";
import {
  PACKAGE_EXTENSION,
  formatBytes,
  readPackageStart,
  type PackageFile,
  type PackagePlan,
  type PackageResult,
} from "@ondify/shared";
import { FormAlert } from "@/components/form-alert";
import { primaryAction } from "@/components/primary-button";
import { ProgressLine } from "@/components/progress-line";
import { quietButton } from "@/components/quiet-button";
import { callApi } from "@/lib/api";

export const Route = createFileRoute("/_app/admin/paquets")({
  beforeLoad: ({ context }) => {
    if (context.viewer.role !== "superadmin") throw redirect({ to: "/admin" });
  },
  head: () => ({ meta: [{ title: "Paquets · Admin · Ondify" }] }),
  component: PackagesPage,
});

const NOT_A_PACKAGE = "Ce fichier n'est pas un paquet Ondify.";

/** The manifest as JSON.parse gives it: sizes stay strings, the server reads them. */
type Manifest = { tracks: unknown[]; files: PackageFile[] };

type Step =
  | { kind: "idle" }
  | { kind: "reading"; name: string }
  | {
      kind: "ready";
      file: File;
      manifest: Manifest;
      dataStart: number;
      plan: PackagePlan;
      /** A send stopped: the button then reads "Réessayer" and asks again what is missing. */
      failed?: boolean;
    }
  | { kind: "sending"; name: string; percent: number }
  | { kind: "done"; result: PackageResult };

const count = (n: number, one: string, many: string) => `${n} ${n === 1 ? one : many}`;

/** Reads the start of the file: where its manifest is, and the manifest itself. */
async function readManifest(file: File) {
  const start = readPackageStart(new Uint8Array(await file.slice(0, 64).arrayBuffer()));
  if (!start) return null;
  const text = await file.slice(start.start, start.start + start.length).text();
  try {
    return { manifest: JSON.parse(text) as Manifest, dataStart: start.start + start.length };
  } catch {
    return null;
  }
}

const pause = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * One file of the package, tried three times: a connection that drops for a moment does not stop
 * the import. "unreadable" when the browser can no longer read the package (moved or changed).
 */
async function sendPart(key: string, part: Blob): Promise<"sent" | "unreadable" | "failed"> {
  const bytes = await part.arrayBuffer().catch(() => null);
  if (!bytes) return "unreadable";
  for (let attempt = 1; attempt <= 3; attempt += 1) {
    const response = await fetch(`/api/admin/packages/files?key=${encodeURIComponent(key)}`, {
      method: "PUT",
      headers: { "content-type": "application/octet-stream", "x-file-size": String(part.size) },
      body: bytes,
    }).catch(() => null);
    if (response?.ok) return "sent";
    if (response && response.status < 500) return "failed";
    await pause(attempt * 2000);
  }
  return "failed";
}

function PackagesPage() {
  const [step, setStep] = useState<Step>({ kind: "idle" });
  const [error, setError] = useState<string | null>(null);

  async function open(file: File) {
    setError(null);
    setStep({ kind: "reading", name: file.name });
    const read = await readManifest(file);
    if (!read) {
      setStep({ kind: "idle" });
      setError(NOT_A_PACKAGE);
      return;
    }
    const plan = await callApi<PackagePlan>("/admin/packages/plan", read.manifest);
    if (!plan.ok) {
      setStep({ kind: "idle" });
      setError(plan.message);
      return;
    }
    setStep({ kind: "ready", file, ...read, plan: plan.data });
  }

  async function run(start: Extract<Step, { kind: "ready" }>) {
    setError(null);
    let ready = start;
    if (start.failed) {
      setStep({ kind: "sending", name: start.file.name, percent: 0 });
      const plan = await callApi<PackagePlan>("/admin/packages/plan", start.manifest);
      if (!plan.ok) {
        setStep(start);
        setError(plan.message);
        return;
      }
      ready = { ...start, plan: plan.data, failed: false };
    }
    const missing = new Set(ready.plan.missing);
    const parts = ready.manifest.files.filter((part) => missing.has(part.key));
    const total = parts.reduce((sum, part) => sum + part.size, 0) || 1;
    let sent = 0;
    setStep({ kind: "sending", name: ready.file.name, percent: 0 });
    for (const part of parts) {
      const begin = ready.dataStart + part.offset;
      const answer = await sendPart(part.key, ready.file.slice(begin, begin + part.size));
      if (answer === "unreadable") {
        setStep({ kind: "idle" });
        setError(
          "Le fichier du paquet n'est plus lisible : il a été déplacé ou modifié. Choisis-le à nouveau ; ce qui est déjà envoyé n'est pas renvoyé.",
        );
        return;
      }
      if (answer === "failed") {
        setStep({ ...ready, failed: true });
        setError("L'envoi s'est arrêté. Réessaie : ce qui est déjà envoyé n'est pas renvoyé.");
        return;
      }
      sent += part.size;
      setStep({
        kind: "sending",
        name: ready.file.name,
        percent: Math.floor((sent / total) * 100),
      });
    }
    setStep({ kind: "sending", name: ready.file.name, percent: 100 });
    const result = await callApi<PackageResult>("/admin/packages/apply", ready.manifest);
    if (!result.ok) {
      setStep(ready);
      setError(result.message);
      return;
    }
    setStep({ kind: "done", result: result.data });
  }

  return (
    <>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="flex min-w-0 flex-col gap-1">
          <h1 className="m-0 text-[28px] leading-[34px] font-medium">Paquets</h1>
          <p className="m-0 max-w-[640px] text-sm leading-5 text-muted">
            Un paquet Ondify transporte le catalogue d'un serveur à un autre : morceaux, artistes,
            catégories, genres et leurs images. Les comptes, les playlists et les titres likés
            restent sur l'ancien serveur. Exporte-le de temps en temps pour garder une copie de ta
            musique.
          </p>
        </div>
        {/* A plain link: the browser downloads the stream itself, with its own progress. */}
        <a href="/api/admin/packages/export" download className={`${quietButton} no-underline`}>
          <DownloadSimpleIcon size={18} aria-hidden="true" />
          Exporter le catalogue
        </a>
      </div>

      {step.kind === "idle" || step.kind === "reading" ? (
        <FileInput
          accept={PACKAGE_EXTENSION}
          value={[]}
          onValueChange={(_value, details) => {
            const file = details.added[0];
            if (file) void open(file);
          }}
          onReject={() => setError(NOT_A_PACKAGE)}
          disabled={step.kind === "reading"}
        >
          <FileInputDropzone className="flex flex-col items-center gap-3 rounded-2xl border border-dashed border-edge/50 bg-hover/40 px-6 py-10 text-center data-[drag-accept]:border-text data-[drag-accept]:bg-hover data-[drag-reject]:border-danger">
            <PackageIcon size={32} aria-hidden="true" className="text-text-2" />
            <p className="m-0 text-xl leading-7 font-medium">
              {step.kind === "reading" ? "Lecture du paquet…" : "Dépose un paquet Ondify ici"}
            </p>
            <p className="m-0 max-w-[520px] text-sm leading-5 text-muted">
              Un fichier {PACKAGE_EXTENSION}. Les morceaux déjà présents ne sont pas ajoutés deux
              fois.
            </p>
            <FileInputTrigger className={`${quietButton} mt-2`}>Choisir un paquet</FileInputTrigger>
          </FileInputDropzone>
        </FileInput>
      ) : null}

      {step.kind === "ready" ? (
        <section
          aria-label="Contenu du paquet"
          className="flex flex-col gap-4 rounded-2xl border border-line bg-hover/40 p-5"
        >
          <div className="flex min-w-0 flex-col gap-1">
            <p className="m-0 truncate text-base leading-6 font-medium">{step.file.name}</p>
            <p className="m-0 text-sm leading-5 text-muted tabular-nums">
              {step.plan.tracks === 0
                ? "Tous ses morceaux sont déjà là."
                : `${count(step.plan.tracks, "morceau", "morceaux")} à ajouter, ${formatBytes(step.plan.bytes)}`}
              {step.plan.artists > 0 ? ` · ${count(step.plan.artists, "artiste", "artistes")}` : ""}
              {step.plan.categories > 0
                ? ` · ${count(step.plan.categories, "catégorie", "catégories")}`
                : ""}
            </p>
            {step.plan.tracks > 0 && step.plan.skippedTracks > 0 ? (
              <p className="m-0 text-sm leading-5 text-muted">
                {count(
                  step.plan.skippedTracks,
                  "morceau déjà présent est ignoré",
                  "morceaux déjà présents sont ignorés",
                )}
                .
              </p>
            ) : null}
          </div>
          <div className="flex flex-wrap gap-3">
            <Button className={primaryAction} onClick={() => void run(step)}>
              {step.failed ? "Réessayer" : "Importer"}
            </Button>
            <Button className={quietButton} onClick={() => setStep({ kind: "idle" })}>
              Annuler
            </Button>
          </div>
        </section>
      ) : null}

      {step.kind === "sending" ? (
        <section
          aria-label="Import en cours"
          className="flex flex-col gap-2 rounded-2xl border border-line bg-hover/40 p-5"
        >
          <p className="m-0 truncate text-base leading-6 font-medium">{step.name}</p>
          <p className="m-0 text-sm leading-5 text-muted tabular-nums" aria-live="polite">
            {step.percent < 100 ? `Envoi des fichiers · ${step.percent} %` : "Ajout au catalogue…"}
          </p>
          <ProgressLine percent={step.percent} />
          <p className="m-0 text-sm leading-5 text-muted">
            Garde cette page ouverte jusqu'à la fin.
          </p>
        </section>
      ) : null}

      {step.kind === "done" ? (
        <section
          aria-label="Import terminé"
          className="flex flex-col gap-3 rounded-2xl border border-line bg-hover/40 p-5"
        >
          <p className="m-0 text-base leading-6 font-medium" role="status">
            {step.result.tracks === 0
              ? "Rien à ajouter : tout le paquet était déjà là."
              : `${count(step.result.tracks, "morceau ajouté", "morceaux ajoutés")} au catalogue.`}
          </p>
          <p className="m-0 text-sm leading-5 text-muted">
            Tu peux supprimer le fichier du paquet sur ton ordinateur.
          </p>
          <div className="flex flex-wrap gap-3">
            <Link to="/admin/bibliotheque" className={primaryAction}>
              Voir la bibliothèque
            </Link>
            <Button className={quietButton} onClick={() => setStep({ kind: "idle" })}>
              Importer un autre paquet
            </Button>
          </div>
        </section>
      ) : null}

      <FormAlert message={error} />
    </>
  );
}
