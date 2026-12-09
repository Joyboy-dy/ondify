import { useState, type FormEvent, type ReactNode } from "react";
import { MagnifyingGlassIcon, UploadSimpleIcon } from "@phosphor-icons/react/ssr";
import { Button } from "@ui-sdk/react/button";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@ui-sdk/react/dialog";
import { Field, FieldLabel } from "@ui-sdk/react/field";
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import { Input } from "@ui-sdk/react/input";
import {
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  type ImageChoice,
  type ImageProposal,
  type ImageView,
} from "@ondify/shared";
import { FormAlert } from "@/components/form-alert";
import { IconTip } from "@/components/icon-tip";
import { quietButton } from "@/components/quiet-button";
import { callApi, sendFile } from "@/lib/api";

type SearchField = { name: string; label: string; value: string };

/**
 * Finds a picture online (the API asks MusicBrainz, Wikidata or Deezer) or takes a file, then
 * stores the chosen one. `path` is the API path of the picture, like /admin/tracks/<id>/cover.
 * With `removable`, the picture can also be taken off (DELETE on the same path).
 */
export function ImagePicker({
  label,
  title,
  description,
  fields,
  path,
  round = false,
  triggerClassName = quietButton,
  ariaLabel,
  icon,
  removable,
  onChanged,
}: {
  label: string;
  title: string;
  description: string;
  fields: SearchField[];
  path: string;
  round?: boolean;
  triggerClassName?: string;
  /** The name a screen reader hears when the visible label repeats on every row. */
  ariaLabel?: string;
  /** Shows the trigger as this icon, with `label` as its tooltip. */
  icon?: ReactNode;
  removable?: { label: string; onRemoved: () => void };
  onChanged: (image: ImageView) => void;
}) {
  const [open, setOpen] = useState(false);
  const [proposals, setProposals] = useState<ImageProposal[] | null>(null);
  const [broken, setBroken] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const search = async (values: Record<string, string>) => {
    setBusy("search");
    setError(null);
    const result = await callApi<ImageProposal[]>(
      `${path}-proposals?${new URLSearchParams(values).toString()}`,
    );
    setBusy(null);
    if (!result.ok) return setError(result.message);
    setBroken(new Set());
    setProposals(result.data);
  };

  const done = (image: ImageView) => {
    onChanged(image);
    setOpen(false);
  };

  const choose = async (proposal: ImageProposal) => {
    setBusy(proposal.fullUrl);
    setError(null);
    const choice: ImageChoice = {
      fullUrl: proposal.fullUrl,
      sourceUrl: proposal.sourceUrl,
      author: proposal.author,
      license: proposal.license,
    };
    const result = await callApi<ImageView>(path, choice);
    setBusy(null);
    if (result.ok) done(result.data);
    else setError(result.message);
  };

  const upload = async (file: File) => {
    setBusy("upload");
    setError(null);
    const result = await sendFile<ImageView>(`${path}/file`, file);
    setBusy(null);
    if (result.ok) done(result.data);
    else setError(result.message);
  };

  const remove = async () => {
    if (!removable) return;
    setBusy("remove");
    setError(null);
    const result = await callApi(path, undefined, "DELETE");
    setBusy(null);
    if (!result.ok) return setError(result.message);
    removable.onRemoved();
    setOpen(false);
  };

  const onSearch = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    void search(Object.fromEntries(fields.map((f) => [f.name, String(form.get(f.name) ?? "")])));
  };

  const shown = proposals?.filter((p) => !broken.has(p.thumbUrl)) ?? [];

  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        setOpen(next);
        if (next && proposals === null && busy === null) {
          void search(Object.fromEntries(fields.map((f) => [f.name, f.value])));
        }
      }}
    >
      {icon ? (
        <IconTip label={label} render={<DialogTrigger />} className={triggerClassName}>
          {icon}
        </IconTip>
      ) : (
        <DialogTrigger className={triggerClassName} aria-label={ariaLabel}>
          {label}
        </DialogTrigger>
      )}
      <DialogBackdrop />
      <DialogContent>
        <div className="flex flex-col gap-1">
          <DialogTitle className="m-0 text-xl leading-7 font-medium">{title}</DialogTitle>
          <DialogDescription className="m-0 text-sm leading-5 text-muted">
            {description}
          </DialogDescription>
        </div>

        <form onSubmit={onSearch} className="flex flex-wrap items-end gap-3">
          {fields.map((field) => (
            <Field key={field.name} className="min-w-[180px] flex-[1_1_200px]">
              <FieldLabel>{field.label}</FieldLabel>
              <Input name={field.name} defaultValue={field.value} autoComplete="off" />
            </Field>
          ))}
          <Button
            type="submit"
            focusableWhenDisabled
            disabled={busy !== null}
            className={`${quietButton} h-[52px]`}
          >
            <MagnifyingGlassIcon size={18} aria-hidden="true" />
            Chercher
          </Button>
        </form>

        <FormAlert message={error} />

        <section aria-label="Images trouvées" aria-busy={busy === "search"}>
          {busy === "search" ? (
            <p className="m-0 text-sm leading-5 text-muted">Recherche en cours…</p>
          ) : proposals !== null && shown.length === 0 ? (
            <p className="m-0 text-sm leading-5 text-muted">
              Rien trouvé. Change la recherche ou envoie ta propre image.
            </p>
          ) : (
            <ul className="m-0 grid list-none grid-cols-2 gap-4 p-0 sm:grid-cols-3 md:grid-cols-4">
              {shown.map((proposal) => (
                <li key={proposal.fullUrl}>
                  <Button
                    type="button"
                    focusableWhenDisabled
                    disabled={busy !== null}
                    onClick={() => void choose(proposal)}
                    className="flex w-full flex-col gap-2 rounded-xl border-0 bg-transparent p-1.5 text-left text-text hover:bg-hover aria-disabled:opacity-60"
                  >
                    <img
                      src={proposal.thumbUrl}
                      alt=""
                      loading="lazy"
                      referrerPolicy="no-referrer"
                      onError={() => setBroken((set) => new Set(set).add(proposal.thumbUrl))}
                      className={`aspect-square w-full bg-hover object-cover ${round ? "rounded-full" : "rounded-lg"}`}
                    />
                    <span className="line-clamp-2 text-sm leading-5 font-medium [overflow-wrap:anywhere]">
                      {busy === proposal.fullUrl ? "Copie en cours…" : proposal.label}
                    </span>
                    {proposal.author || proposal.license ? (
                      <span className="line-clamp-2 text-xs leading-4 text-muted [overflow-wrap:anywhere]">
                        {[proposal.author, proposal.license].filter(Boolean).join(" · ")}
                      </span>
                    ) : null}
                  </Button>
                </li>
              ))}
            </ul>
          )}
        </section>

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <FileInput
            accept={[...IMAGE_TYPES]}
            maxSize={MAX_IMAGE_BYTES}
            value={[]}
            disabled={busy !== null}
            onValueChange={(_value, details) => {
              const file = details.added[0];
              if (file) void upload(file);
            }}
            onReject={() => setError("Choisis une image JPEG, PNG ou WebP de 10 Mo au plus.")}
          >
            <FileInputTrigger className={quietButton}>
              <UploadSimpleIcon size={18} aria-hidden="true" />
              {busy === "upload" ? "Envoi en cours…" : "Envoyer une image"}
            </FileInputTrigger>
          </FileInput>
          <span className="flex flex-wrap gap-1">
            {removable ? (
              <Button
                type="button"
                className="row-action"
                focusableWhenDisabled
                disabled={busy !== null}
                onClick={() => void remove()}
              >
                {busy === "remove" ? "Retrait en cours…" : removable.label}
              </Button>
            ) : null}
            <DialogClose className="row-action">Fermer</DialogClose>
          </span>
        </div>
      </DialogContent>
    </Dialog>
  );
}
