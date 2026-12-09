import { PlayIcon } from "@phosphor-icons/react/ssr";
import type { TrackCard } from "@ondify/shared";
import { DownloadAll } from "@/features/offline/download-buttons";
import { playTracks } from "@/features/player/player-store";
import type { QueueSource } from "@/features/player/queue";

/** "Tout lire" and "Télécharger", above the tracks of a category or an artist. */
export function PlayAll({ tracks, source }: { tracks: TrackCard[]; source: QueueSource }) {
  if (tracks.length === 0) return null;
  return (
    <div className="flex flex-wrap items-center gap-3">
      <button
        type="button"
        // From the start, even when the first track is the one in the player.
        onClick={() => playTracks(tracks, 0, source, 0)}
        className="inline-flex h-11 items-center gap-2.5 rounded-[10px] bg-text pr-5 pl-4 text-sm font-medium text-bg hover:opacity-90"
      >
        <PlayIcon weight="fill" size={16} aria-hidden="true" />
        Tout lire
      </button>
      <DownloadAll tracks={tracks} />
    </div>
  );
}

/** A category or an artist that no longer exists. */
export function GonePage({ message }: { message: string }) {
  return (
    <div className="flex flex-col gap-1">
      <h1 className="m-0 text-[28px] leading-[34px] font-medium">Introuvable</h1>
      <p className="m-0 text-sm leading-5 text-muted">{message}</p>
    </div>
  );
}
