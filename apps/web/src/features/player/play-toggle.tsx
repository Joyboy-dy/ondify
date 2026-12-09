import { PauseIcon, PlayIcon } from "@phosphor-icons/react/ssr";
import type { TrackCard } from "@ondify/shared";
import { currentTrack, playTracks, togglePlay, usePlayer } from "./player-store";
import type { QueueSource } from "./queue";

/** Plays one track in the app's player, or pauses it when it is the one playing. */
export function PlayToggle({
  track,
  source,
  className = "",
}: {
  track: TrackCard;
  source: QueueSource;
  className?: string;
}) {
  const isCurrent = usePlayer((s) => currentTrack(s)?.id === track.id);
  const playing = usePlayer((s) => s.playing) && isCurrent;
  return (
    <button
      type="button"
      aria-label={playing ? `Mettre en pause ${track.title}` : `Écouter ${track.title}`}
      onClick={() => (isCurrent ? togglePlay() : playTracks([track], 0, source))}
      className={`grid size-12 place-items-center rounded-full border-0 bg-text text-bg shadow-[0_8px_20px_rgb(0_0_0/0.35)] hover:scale-105 ${className}`}
    >
      {playing ? (
        <PauseIcon weight="fill" size={20} aria-hidden="true" />
      ) : (
        <PlayIcon weight="fill" size={20} aria-hidden="true" />
      )}
    </button>
  );
}
