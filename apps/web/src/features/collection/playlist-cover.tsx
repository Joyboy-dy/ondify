import { useState, type ReactNode } from "react";
import { CheckIcon, PencilSimpleIcon, UploadSimpleIcon } from "@phosphor-icons/react/ssr";
import { useRouter } from "@tanstack/react-router";
import {
  Dialog,
  DialogBackdrop,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogTitle,
} from "@ui-sdk/react/dialog";
import { FileInput, FileInputTrigger } from "@ui-sdk/react/file-input";
import {
  BRAND_TONES,
  IMAGE_TYPES,
  MAX_IMAGE_BYTES,
  type CoverRef,
  type PlaylistLook,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { FormAlert } from "@/components/form-alert";
import { IconTip } from "@/components/icon-tip";
import { quietButton } from "@/components/quiet-button";
import { CategoryCover, ToneCover } from "@/features/listen/category-art";
import { callApi, sendFile } from "@/lib/api";

/** What each brand tone is called, for a screen reader and the tooltip. */
const TONE_NAMES: Record<(typeof BRAND_TONES)[number], string> = {
  "#24434e": "Sarcelle",
  "#a04e33": "Rouille",
  "#7a5c3c": "Sable",
  "#4b3b5c": "Prune",
  "#3e5a48": "Mousse",
  "#2f4a6b": "Encre",
  "#6b3a3a": "Lie-de-vin",
  "#5a5048": "Pierre",
};

type Playlist = PlaylistLook & { id: string };

/** A playlist's square: the picture its owner sent, else the tone they chose, else the covers of
 *  its tracks. Decorative. */
export function PlaylistCover({
  playlist,
  covers,
  className,
}: {
  playlist: Playlist;
  covers: CoverRef[];
  className: string;
}) {
  if (!playlist.cover && playlist.tone) {
    return <ToneCover seed={playlist.id} tone={playlist.tone} className={className} />;
  }
  return (
    <CategoryCover id={playlist.id} cover={playlist.cover} covers={covers} className={className} />
  );
}

/** The cover at the top of the playlist page: for its owner (`onEdit`), hovering it (or focusing
 *  it) offers to change it, as music apps do. */
export function EditableCover({
  playlist,
  covers,
  onEdit,
}: {
  playlist: Playlist;
  covers: CoverRef[];
  onEdit?: () => void;
}) {
  return (
    <div className="group relative size-40 flex-none md:size-[200px]">
      <PlaylistCover
        playlist={playlist}
        covers={covers}
        className="size-full !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.4)]"
      />
      {onEdit && (
        <button
          type="button"
          onClick={onEdit}
          className="absolute inset-0 flex flex-col items-center justify-center gap-2 rounded-xl bg-black/55 text-sm leading-5 font-medium text-text opacity-0 transition-opacity group-hover:opacity-100 focus-visible:opacity-100 motion-reduce:transition-none"
        >
          <PencilSimpleIcon size={32} aria-hidden="true" />
          Changer la pochette
        </button>
      )}
    </div>
  );
}

const choice =
  "relative block w-full rounded-lg p-0 ring-offset-2 ring-offset-surface outline-none hover:opacity-90 focus-visible:ring-2 focus-visible:ring-text aria-disabled:opacity-60 aria-pressed:ring-2 aria-pressed:ring-text";

function Choice({
  label,
  selected,
  disabled,
  onChoose,
  children,
}: {
  label: string;
  selected: boolean;
  disabled: boolean;
  onChoose: () => void;
  children: ReactNode;
}) {
  return (
    <IconTip
      label={label}
      aria-pressed={selected}
      aria-disabled={disabled || undefined}
      onClick={() => {
        if (!disabled && !selected) onChoose();
      }}
      className={choice}
    >
      {children}
      {selected ? (
        <span className="absolute right-1.5 bottom-1.5 grid size-6 place-items-center rounded-full bg-text text-bg">
          <CheckIcon size={14} weight="bold" aria-hidden="true" />
        </span>
      ) : null}
    </IconTip>
  );
}

/** Picks the playlist's cover: back to its tracks' covers, one of the brand's tones, or a
 *  picture of the listener's own. Each choice applies at once. */
export function PlaylistCoverDialog({
  playlist,
  covers,
  open,
  onOpenChange,
}: {
  playlist: Playlist;
  covers: CoverRef[];
  open: boolean;
  onOpenChange: (open: boolean) => void;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const path = `/playlists/${playlist.id}/cover`;

  const apply = async (key: string, call: () => Promise<{ ok: boolean; message?: string }>) => {
    setBusy(key);
    setError(null);
    const result = await call();
    if (result.ok) await router.invalidate();
    setBusy(null);
    if (!result.ok) return setError(result.message ?? null);
    onOpenChange(false);
  };
  const chooseTone = (tone: string | null) =>
    void apply(tone ?? "auto", () => callApi(path, { tone }, "PUT"));
  const upload = (file: File) => void apply("upload", () => sendFile(`${path}/file`, file));

  const tile = "aspect-square w-full";
  return (
    <Dialog
      open={open}
      onOpenChange={(next) => {
        if (busy === null) onOpenChange(next);
        if (next) setError(null);
      }}
    >
      <DialogBackdrop />
      <DialogContent className="!w-[min(520px,calc(100vw-24px))]">
        <div className="flex flex-col gap-1">
          <DialogTitle className="m-0 text-xl leading-7 font-medium">
            Changer la pochette
          </DialogTitle>
          <DialogDescription className="m-0 text-sm leading-5 text-muted">
            Une couleur, ou ta propre image. « Automatique » reprend les pochettes des morceaux.
          </DialogDescription>
        </div>

        <ul className="m-0 grid list-none grid-cols-3 gap-3 p-0 sm:grid-cols-5">
          {playlist.cover ? (
            <li>
              <Choice label="Ton image" selected disabled={busy !== null} onChoose={() => {}}>
                <Artwork
                  image={playlist.cover}
                  kind="cover"
                  seed={playlist.id}
                  className={`${tile} !rounded-lg`}
                />
              </Choice>
            </li>
          ) : null}
          <li>
            <Choice
              label="Automatique"
              selected={!playlist.cover && !playlist.tone}
              disabled={busy !== null}
              onChoose={() => chooseTone(null)}
            >
              <CategoryCover id={playlist.id} covers={covers} className={`${tile} !rounded-lg`} />
            </Choice>
          </li>
          {BRAND_TONES.map((tone) => (
            <li key={tone}>
              <Choice
                label={TONE_NAMES[tone]}
                selected={!playlist.cover && playlist.tone === tone}
                disabled={busy !== null}
                onChoose={() => chooseTone(tone)}
              >
                <ToneCover seed={playlist.id} tone={tone} className={`${tile} !rounded-lg`} />
              </Choice>
            </li>
          ))}
        </ul>

        <FormAlert message={error} />

        <div className="flex flex-wrap items-center justify-between gap-3 border-t border-line pt-4">
          <FileInput
            accept={[...IMAGE_TYPES]}
            maxSize={MAX_IMAGE_BYTES}
            value={[]}
            disabled={busy !== null}
            onValueChange={(_value, details) => {
              const file = details.added[0];
              if (file) upload(file);
            }}
            onReject={() => setError("Choisis une image JPEG, PNG ou WebP de 10 Mo au plus.")}
          >
            <FileInputTrigger className={quietButton}>
              <UploadSimpleIcon size={18} aria-hidden="true" />
              {busy === "upload" ? "Envoi en cours…" : "Importer une image"}
            </FileInputTrigger>
          </FileInput>
          <DialogClose className="row-action">Fermer</DialogClose>
        </div>
      </DialogContent>
    </Dialog>
  );
}
