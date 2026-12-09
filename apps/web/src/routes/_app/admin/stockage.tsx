import { useState } from "react";
import { createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import {
  CaretDownIcon,
  CloudArrowUpIcon,
  HardDrivesIcon,
  MinusIcon,
  PlusIcon,
} from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import { Collapsible, CollapsiblePanel, CollapsibleTrigger } from "@ui-sdk/react/collapsible";
import {
  NumberInput,
  NumberInputControl,
  NumberInputDecrement,
  NumberInputGroup,
  NumberInputIncrement,
} from "@ui-sdk/react/number-input";
import { GIB, formatBytes, type StorageBackend, type Usage } from "@ondify/shared";
import { CopyButton } from "@/components/copy-button";
import { FormAlert } from "@/components/form-alert";
import { UsageMeter } from "@/components/usage-meter";
import { callApi } from "@/lib/api";
import { getStorage } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/stockage")({
  beforeLoad: ({ context }) => {
    if (context.viewer.role !== "superadmin") throw redirect({ to: "/admin" });
  },
  loader: () => getStorage(),
  head: () => ({ meta: [{ title: "Stockage · Admin · Ondify" }] }),
  component: StoragePage,
});

/** An AAC 256 kbit/s track of about 3 min 30 s, before the first import gives a real average. */
const TYPICAL_TRACK_BYTES = 7 * 1024 * 1024;
const SYNC_COMMAND = "rclone sync rustfs:ondify r2:ondify --progress";

const whole = new Intl.NumberFormat("fr-FR", { maximumFractionDigits: 0 });

/** "Environ 1 500 morceaux", rounded so it does not pretend to be exact. */
function tracksThatFit(quotaBytes: number, averageBytes: number | null): string {
  const count = quotaBytes / (averageBytes ?? TYPICAL_TRACK_BYTES);
  const step = count >= 1000 ? 100 : count >= 100 ? 10 : 1;
  return whole.format(Math.max(1, Math.round(count / step) * step));
}

function Place({
  Icon,
  title,
  text,
  active,
  children,
}: {
  Icon: typeof HardDrivesIcon;
  title: string;
  text: string;
  active: boolean;
  children?: React.ReactNode;
}) {
  return (
    <div className="grid grid-cols-[24px_minmax(0,1fr)] gap-x-5 gap-y-2 px-3 py-4 md:grid-cols-[24px_minmax(0,1fr)_auto] md:items-center">
      <Icon size={24} aria-hidden="true" className="text-text-2" />
      <div className="flex flex-col gap-0.5">
        <span className="text-base leading-6 font-medium">{title}</span>
        <span className="text-sm leading-5 text-muted">{text}</span>
      </div>
      <div className="col-start-2 flex items-center gap-4 md:col-start-auto md:justify-end">
        <span className={`text-sm leading-5 ${active ? "" : "text-muted"}`}>
          {active ? "Utilisé en ce moment" : "Pas utilisé"}
        </span>
        {children}
      </div>
    </div>
  );
}

function R2Guide({ backend }: { backend: StorageBackend }) {
  return (
    <Collapsible className="flex flex-col">
      <Place
        Icon={CloudArrowUpIcon}
        title="Cloudflare R2, en secours"
        text="Pour changer de serveur ou garder une copie ailleurs. La recopie se fait avec rclone, étape par étape."
        active={backend === "r2"}
      >
        <CollapsibleTrigger className="group inline-flex h-9 items-center gap-2 rounded-[10px] border border-edge/40 bg-transparent px-3.5 text-sm font-medium text-text hover:bg-hover">
          Marche à suivre
          <CaretDownIcon
            size={14}
            aria-hidden="true"
            className="transition-transform group-data-[open]:rotate-180 motion-reduce:transition-none"
          />
        </CollapsibleTrigger>
      </Place>
      <CollapsiblePanel>
        <ol className="m-0 mb-2 ml-[56px] flex max-w-[640px] flex-col gap-3 pl-5 text-sm leading-6 text-text-2">
          <li>
            Dans Cloudflare, crée un bucket R2 nommé ondify et une clé d'accès qui peut y lire et
            écrire.
          </li>
          <li>
            Sur le serveur, configure rclone avec deux accès : rustfs (le stockage actuel) et r2.
          </li>
          <li className="flex flex-col gap-2">
            Recopie tous les fichiers, autant de fois que tu veux : seules les différences passent.
            <span className="flex flex-wrap items-center gap-x-4 gap-y-2">
              <code className="rounded-lg bg-hover px-2.5 py-1.5 font-mono text-[13px] leading-5 text-text [overflow-wrap:anywhere]">
                {SYNC_COMMAND}
              </code>
              <CopyButton text={SYNC_COMMAND} />
            </span>
          </li>
          <li>
            Dans la configuration du serveur, remplace l'adresse et les clés du stockage par celles
            de R2, puis redémarre Ondify. Le détail est dans le README du projet.
          </li>
        </ol>
      </CollapsiblePanel>
    </Collapsible>
  );
}

function StoragePage() {
  const info = Route.useLoaderData();
  const router = useRouter();
  const [quotaGib, setQuotaGib] = useState<number | null>(
    info ? Math.round(info.quotaBytes / GIB) : null,
  );
  const [error, setError] = useState<string | null>(null);

  if (!info) {
    return (
      <p role="alert" className="m-0 text-sm leading-5 text-danger">
        Le stockage ne répond pas pour l'instant. Recharge la page dans un moment.
      </p>
    );
  }

  const currentGib = Math.round(info.quotaBytes / GIB);
  const free = Math.max(0, info.quotaBytes - info.usedBytes);
  const changed = quotaGib !== null && quotaGib !== currentGib;

  const save = async () => {
    if (quotaGib === null) return;
    const result = await callApi<Usage>("/admin/storage/quota", { quotaGib }, "PUT");
    setError(result.ok ? null : result.message);
    if (result.ok) await router.invalidate();
  };

  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Stockage</h1>
        <p className="m-0 text-sm leading-5 text-muted">Réservé au propriétaire.</p>
      </div>

      <section aria-label="Espace utilisé" className="flex flex-col gap-4 tabular-nums">
        <p className="m-0 flex flex-wrap items-baseline gap-x-3">
          <span className="text-[40px] leading-[48px] font-medium">
            {formatBytes(info.usedBytes)}
          </span>
          <span className="text-base leading-6 text-muted">
            utilisés sur {formatBytes(info.quotaBytes)}
          </span>
        </p>
        <UsageMeter usage={info} thick />
        <div className="flex flex-wrap gap-x-10 gap-y-2 text-sm leading-5 text-muted">
          <span>
            <span className="text-text">{formatBytes(free)}</span> libres
          </span>
          <span>
            Environ {tracksThatFit(info.quotaBytes, info.averageTrackBytes)} morceaux tiennent dans{" "}
            {formatBytes(info.quotaBytes)}
          </span>
          {info.serverFreeBytes !== null ? (
            <span>{formatBytes(info.serverFreeBytes)} libres sur le serveur</span>
          ) : null}
        </div>
      </section>

      <section
        aria-labelledby="quota-title"
        className="flex flex-wrap items-end gap-x-6 gap-y-4 rounded-2xl border border-line bg-surface p-6"
      >
        <div className="flex min-w-[240px] flex-[1_1_280px] flex-col gap-1">
          <h2 id="quota-title" className="m-0 text-xl leading-7 font-medium">
            Quota de l'appli
          </h2>
          <p className="m-0 text-sm leading-5 text-muted">
            Au-delà, l'import est refusé avec un message clair. Le reste du serveur reste libre.
          </p>
        </div>
        <NumberInput
          value={quotaGib}
          onValueChange={(value) => setQuotaGib(value)}
          min={1}
          max={100_000}
          step={1}
          locale="fr-FR"
          format={{ style: "unit", unit: "gigabyte", maximumFractionDigits: 0 }}
        >
          <NumberInputGroup className="flex h-11 items-center overflow-hidden rounded-[10px] border border-edge/40">
            <NumberInputDecrement
              aria-label="Retirer 1 Go"
              className="grid h-11 w-11 place-items-center bg-transparent text-text hover:bg-hover"
            >
              <MinusIcon size={16} aria-hidden="true" />
            </NumberInputDecrement>
            <NumberInputControl
              aria-label="Quota"
              className="h-11 w-24 border-x border-line bg-transparent text-center text-base font-medium text-text outline-none"
            />
            <NumberInputIncrement
              aria-label="Ajouter 1 Go"
              className="grid h-11 w-11 place-items-center bg-transparent text-text hover:bg-hover"
            >
              <PlusIcon size={16} aria-hidden="true" />
            </NumberInputIncrement>
          </NumberInputGroup>
        </NumberInput>
        <Button
          type="button"
          disabled={!changed}
          focusableWhenDisabled
          onClick={save}
          className="h-11 rounded-[10px] bg-accent px-5 text-sm font-medium text-on-accent aria-disabled:opacity-50"
        >
          {changed ? `Passer à ${whole.format(quotaGib)} Go` : "Quota en place"}
        </Button>
        <div className="w-full">
          <FormAlert message={error} />
        </div>
      </section>

      <section aria-labelledby="places-title" className="flex flex-col">
        <h2 id="places-title" className="m-0 mb-2 text-xl leading-7 font-medium">
          Où sont rangés les fichiers
        </h2>
        <Place
          Icon={HardDrivesIcon}
          title="Sur le serveur, avec RustFS"
          text="Les morceaux restent sur le disque du serveur."
          active={info.backend === "rustfs"}
        />
        <div className="border-t border-line">
          <R2Guide backend={info.backend} />
        </div>
      </section>
    </>
  );
}
