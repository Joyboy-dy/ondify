import { useEffect, useMemo, useRef, useState } from "react";
import {
  interludeProgress,
  interludes,
  isTimed,
  lineAt,
  type LyricLine,
  type TrackLyrics,
} from "@ondify/shared";
import { callApi } from "@/lib/api";
import { seek, usePlayer } from "./player-store";

// The lyrics of the tracks heard in this tab, asked for once each.
const cache = new Map<string, Promise<LyricLine[] | null>>();

/** After an admin saves a track's lyrics, the player asks for them again. */
export const forgetLyrics = (trackId: string) => cache.delete(trackId);

// A track from Découvrir ("audius:…") has no lyrics here.
const fromPlatform = (trackId: string) => trackId.includes(":");

function lyricsOf(trackId: string): Promise<LyricLine[] | null> {
  if (fromPlatform(trackId)) return Promise.resolve([]);
  let lines = cache.get(trackId);
  if (!lines) {
    lines = callApi<TrackLyrics>(`/tracks/${encodeURIComponent(trackId)}/lyrics`).then((result) => {
      // A failure is not kept: the next opening tries again.
      if (!result.ok) cache.delete(trackId);
      return result.ok ? result.data.lines : null;
    });
    cache.set(trackId, lines);
  }
  return lines;
}

const lineText =
  "m-0 max-w-[760px] text-2xl leading-9 font-medium [overflow-wrap:anywhere] md:text-[32px] md:leading-[42px]";
/** A note about the lyrics is not a sung line: plain text size. */
const notice = "m-0 text-base leading-6 text-text-2";

/** The words of the track playing: the sung line in full light, a touch on a line goes there. */
export function LyricsPanel({ trackId, className = "" }: { trackId: string; className?: string }) {
  const [loaded, setLoaded] = useState<{ trackId: string; lines: LyricLine[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    void lyricsOf(trackId).then((lines) => {
      if (live) setLoaded({ trackId, lines });
    });
    return () => {
      live = false;
    };
  }, [trackId]);

  const lines = loaded?.trackId === trackId ? loaded.lines : undefined;
  return (
    <section
      aria-label="Paroles"
      aria-busy={lines === undefined || undefined}
      // Lines that scroll by fade in at the top and out at the bottom instead of being cut.
      className={`relative flex flex-col overflow-y-auto overscroll-contain ${lines && isTimed(lines) ? "[mask-image:linear-gradient(to_bottom,transparent,black_8%,black_82%,transparent)]" : ""} ${className}`}
    >
      {lines === undefined ? null : lines === null ? (
        <p className={notice}>Les paroles ne se chargent pas pour l'instant.</p>
      ) : lines.length === 0 ? (
        <p className={notice}>
          {fromPlatform(trackId)
            ? "Pas de paroles pour les morceaux de Découvrir."
            : "Pas encore de paroles pour ce morceau."}
        </p>
      ) : isTimed(lines) ? (
        <TimedLines lines={lines} />
      ) : (
        <div className="flex flex-col gap-3">
          {lines.map((line, index) => (
            <p key={`${index}:${line.text}`} className={`${lineText} text-text-2`}>
              {line.text}
            </p>
          ))}
        </div>
      )}
    </section>
  );
}

function TimedLines({ lines }: { lines: LyricLine[] }) {
  const pauses = useMemo(() => interludes(lines), [lines]);
  const current = usePlayer((s) => lineAt(lines, s.position * 1000));
  // The pause the music is in, as the index of the line before it (-1: the intro).
  const resting = usePlayer(
    (s) =>
      pauses.find((after) => interludeProgress(lines, after, s.position * 1000) !== null) ?? null,
  );
  // Its dots light up one by one as the next line comes.
  const lit = usePlayer((s) => {
    const progress = resting === null ? null : interludeProgress(lines, resting, s.position * 1000);
    return progress === null ? 0 : Math.min(3, Math.floor(progress * 3) + 1);
  });
  const focus = resting !== null ? `pause-${resting}` : `line-${Math.max(0, current)}`;
  const list = useRef<HTMLOListElement>(null);
  // Scrolling by hand reads ahead in peace: the lyrics follow the song again a moment later.
  const followFrom = useRef(0);

  useEffect(() => {
    const box = list.current?.parentElement;
    if (!box) return;
    const hold = () => {
      followFrom.current = Date.now() + 4_000;
    };
    box.addEventListener("wheel", hold, { passive: true });
    box.addEventListener("touchmove", hold, { passive: true });
    return () => {
      box.removeEventListener("wheel", hold);
      box.removeEventListener("touchmove", hold);
    };
  }, []);

  useEffect(() => {
    const item = list.current?.querySelector(`[data-focus="${focus}"]`);
    const box = list.current?.parentElement;
    if (!(item instanceof HTMLElement) || !box || Date.now() < followFrom.current) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The sung line sits a third of the way down, with what comes next in view.
    box.scrollTo({
      top: item.offsetTop - box.clientHeight / 3,
      behavior: still ? "auto" : "smooth",
    });
  }, [focus]);

  const pause = (after: number) => (
    <Interlude key={`pause-${after}`} id={`pause-${after}`} lit={resting === after ? lit : 0} />
  );
  return (
    <ol ref={list} className="m-0 flex list-none flex-col gap-4 p-0 pt-[8vh] pb-[40vh] md:gap-5">
      {pauses.includes(-1) && pause(-1)}
      {lines.map((line, index) => {
        const sung = index === current && resting === null;
        return [
          <li key={`${line.timeMs}:${line.text}`} data-focus={`line-${index}`}>
            <button
              type="button"
              onClick={() => {
                followFrom.current = 0;
                seek((line.timeMs ?? 0) / 1000);
              }}
              aria-current={sung ? "true" : undefined}
              className={`${lineText} block w-full border-0 bg-transparent p-0 text-left transition-colors duration-500 motion-reduce:transition-none ${
                sung ? "text-text" : "text-muted hover:text-text-2"
              }`}
            >
              {line.text}
            </button>
          </li>,
          pauses.includes(index) && pause(index),
        ];
      })}
    </ol>
  );
}

/** Three dots where the music plays without words; they light up as the next line nears. */
function Interlude({ id, lit }: { id: string; lit: number }) {
  return (
    <li aria-hidden="true" data-focus={id} className="flex h-9 items-center gap-2.5 md:h-[42px]">
      {[1, 2, 3].map((dot) => (
        <span
          key={dot}
          className={`size-2.5 rounded-full bg-text transition-opacity duration-700 motion-reduce:transition-none ${
            lit >= dot ? "opacity-100" : lit > 0 ? "opacity-35" : "opacity-20"
          }`}
        />
      ))}
    </li>
  );
}
