import { usePlayer } from "./player-store";

/**
 * The small wave that marks the current track, the brand's "onde". It runs while the music plays
 * and holds still in pause; its ends fade, as everywhere the app cuts something off.
 */
export function PlayingWave() {
  const playing = usePlayer((s) => s.playing);
  return (
    <svg
      role="img"
      aria-label="En cours"
      width="18"
      height="12"
      viewBox="0 0 18 12"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      className="flex-none text-accent-text [mask-image:linear-gradient(90deg,transparent,#000_25%,#000_75%,transparent)]"
    >
      {/* Two periods wider than the box: sliding one period (9) brings back the same wave. */}
      <path
        d="M-8 6 Q-5.75 0 -3.5 6 T1 6 T5.5 6 T10 6 T14.5 6 T19 6 T23.5 6 T28 6"
        className="playing-wave"
        data-playing={playing || undefined}
      />
    </svg>
  );
}
