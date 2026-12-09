import { PlayIcon } from "@phosphor-icons/react/ssr";
import type { TrackCard } from "@ondify/shared";
import { playTracks } from "@/features/player/player-store";
import type { QueueSource } from "@/features/player/queue";

export function PlayAll({ tracks, source }: { tracks: TrackCard[]; source: QueueSource }) {
  if (tracks.length === 0) return null;
  return (
    <button
      type="button"
      onClick={() => playTracks(tracks, 0, source)}
      className="inline-flex h-11 items-center gap-2.5 self-start rounded-[10px] bg-text pr-5 pl-4 text-sm font-medium text-bg hover:opacity-90"
    >
      <PlayIcon weight="fill" size={16} aria-hidden="true" />
      Tout lire
    </button>
  );
}

/** A category or an artist that no longer exists. */
export function GonePage({ message }: { message: string }) {
  return (
    <>
      <h1 className="m-0 text-[28px] leading-[34px] font-medium">Introuvable</h1>
      <p className="m-0 -mt-6 text-muted">{message}</p>
    </>
  );
}
