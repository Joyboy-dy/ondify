import { useEffect, useRef, useState } from "react";
import { isTimed, lineAt, type LyricLine, type TrackLyrics } from "@ondify/shared";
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

const lineText = "m-0 text-xl leading-8 font-medium md:text-[28px] md:leading-10";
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
      className={`relative flex flex-col overflow-y-auto overscroll-contain ${className}`}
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
  const current = usePlayer((s) => lineAt(lines, s.position * 1000));
  const list = useRef<HTMLOListElement>(null);

  useEffect(() => {
    const item = list.current?.children[Math.max(0, current)];
    const box = list.current?.parentElement;
    if (!(item instanceof HTMLElement) || !box) return;
    const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
    // The sung line sits a third of the way down, with what comes next in view.
    box.scrollTo({
      top: item.offsetTop - box.clientHeight / 3,
      behavior: still ? "auto" : "smooth",
    });
  }, [current]);

  return (
    <ol ref={list} className="m-0 flex list-none flex-col gap-3 p-0 pb-[30vh]">
      {lines.map((line, index) => (
        <li key={`${line.timeMs}:${line.text}`}>
          <button
            type="button"
            onClick={() => seek((line.timeMs ?? 0) / 1000)}
            aria-current={index === current ? "true" : undefined}
            className={`${lineText} block w-full border-0 bg-transparent p-0 text-left transition-colors duration-200 ${
              index === current ? "text-text" : "text-muted hover:text-text-2"
            }`}
          >
            {line.text}
          </button>
        </li>
      ))}
    </ol>
  );
}
