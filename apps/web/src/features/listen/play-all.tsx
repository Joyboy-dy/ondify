import { useEffect, useRef, useState, type ReactNode, type RefObject } from "react";
import { createPortal } from "react-dom";
import { PauseIcon, PlayIcon, ShuffleIcon } from "@phosphor-icons/react/ssr";
import type { TrackCard } from "@ondify/shared";
import { IconTip } from "@/components/icon-tip";
import { DownloadAll } from "@/features/offline/download-buttons";
import { playTracks, shuffleTracks, togglePlay, usePlayer } from "@/features/player/player-store";
import type { QueueSource } from "@/features/player/queue";
import { TOP_BAR_SLOT } from "./top-bar";

/** The top bar's height on a computer (a little less on a phone: close enough). */
const BAR_HEIGHT = 64;

/** Whether the element, once it is on the page (`present`), has gone up under the top bar. */
function useUnderBar(ref: RefObject<HTMLElement | null>, present: boolean) {
  const [under, setUnder] = useState(false);
  useEffect(() => {
    const node = ref.current;
    if (!node) return;
    const observer = new IntersectionObserver(
      ([entry]) => setUnder(!entry.isIntersecting && entry.boundingClientRect.top < BAR_HEIGHT),
      { rootMargin: `-${BAR_HEIGHT}px 0px 0px 0px` },
    );
    observer.observe(node);
    return () => observer.disconnect();
  }, [ref, present]);
  return under;
}

/**
 * The collection's name and a play button in the top bar once its header has scrolled away, as
 * in Spotify: what is on screen stays named, and playing it stays one click away. Only rendered
 * in the browser, after a scroll, so the bar is there to hold it.
 */
function BarTitle({ name, play }: { name: string; play: Play }) {
  const slot = document.getElementById(TOP_BAR_SLOT);
  if (!slot) return null;
  return createPortal(
    <div className="bar-title flex min-w-0 items-center gap-3 transition-opacity duration-200 starting:opacity-0 motion-reduce:transition-none">
      <IconTip
        label={play.label}
        side="bottom"
        onClick={play.run}
        className="grid size-9 flex-none place-items-center rounded-full bg-text text-bg hover:opacity-90"
      >
        <play.Icon weight="fill" size={16} aria-hidden="true" />
      </IconTip>
      <span className="truncate text-base leading-6 font-medium">{name}</span>
    </div>,
    slot,
  );
}

type Play = { label: string; Icon: typeof PlayIcon; run: () => void };

/**
 * The collection's play button follows the player: while a track of this page plays it pauses,
 * once paused it resumes, and from anywhere else it plays the page from the start.
 */
function usePlay(tracks: TrackCard[], source: QueueSource): Play {
  const here = usePlayer((s) => {
    const queue = s.queue;
    if (queue?.source.href !== source.href) return false;
    // At the end the list waits on its last track, back at its start: it is over, not paused.
    return s.playing || s.position > 0 || queue.index < queue.tracks.length - 1;
  });
  const playing = usePlayer((s) => s.playing) && here;
  if (playing) return { label: "Pause", Icon: PauseIcon, run: togglePlay };
  if (here) return { label: "Reprendre", Icon: PlayIcon, run: togglePlay };
  // From the start, even when the first track is the one in the player.
  return { label: "Tout lire", Icon: PlayIcon, run: () => playTracks(tracks, 0, source, 0) };
}

/** "Tout lire", shuffle and download; `children` adds the page's own actions to the row. */
export function PlayAll({
  tracks,
  source,
  children,
}: {
  tracks: TrackCard[];
  source: QueueSource;
  children?: ReactNode;
}) {
  const row = useRef<HTMLDivElement>(null);
  const under = useUnderBar(row, tracks.length > 0);
  const play = usePlay(tracks, source);
  if (tracks.length === 0) return children ? <div className="flex gap-3">{children}</div> : null;
  return (
    <div ref={row} className="flex flex-wrap items-center gap-3">
      {under && <BarTitle name={source.label} play={play} />}
      <button
        type="button"
        onClick={play.run}
        className="inline-flex h-11 items-center gap-2.5 rounded-[10px] bg-text pr-5 pl-4 text-sm font-medium text-bg hover:opacity-90"
      >
        <play.Icon weight="fill" size={16} aria-hidden="true" />
        {play.label}
      </button>
      {tracks.length > 1 ? (
        <IconTip
          label="Lecture aléatoire"
          onClick={() => shuffleTracks(tracks, source)}
          // As tall as "Tout lire" beside it.
          className="grid size-11 flex-none place-items-center rounded-full text-text-2 hover:bg-hover hover:text-text"
        >
          <ShuffleIcon size={20} aria-hidden="true" />
        </IconTip>
      ) : null}
      <DownloadAll tracks={tracks} />
      {children}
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
