import { useState, type MouseEvent } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowCircleDownIcon, CheckIcon, UsersThreeIcon } from "@phosphor-icons/react/ssr";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  formatDuration,
  trackCount,
  trackSubtitle,
  type ArtistRow,
  type TrackCard,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { Marquee } from "@/components/marquee";
import { SaveButton, rowAction } from "@/features/collection/save-button";
import { TrackMenu } from "@/features/collection/track-menu";
import { useDownloads } from "@/features/offline/downloads";
import { currentTrack, playTracks, usePlayer } from "@/features/player/player-store";
import { PlayingWave } from "@/features/player/playing-wave";
import type { QueueSource } from "@/features/player/queue";
import { SelectionBar } from "./selection-bar";

const usePlayingId = () => usePlayer((s) => currentTrack(s)?.id ?? null);

/** Shown to the admin team only, on a track listeners do not see. */
function TeamMark() {
  return (
    <span title="Réservé à l'équipe" className="flex flex-none">
      <UsersThreeIcon size={16} role="img" aria-label="Réservé à l'équipe" />
    </span>
  );
}

const NONE = new Set<string>();

/** Numbered rows; pressing one plays the list from there. On a playlist's page, each row's menu
 *  also orders the playlist.
 *
 *  Ctrl+click (or "Sélectionner" in a row's menu) picks tracks instead: then a press picks or
 *  drops a row, Shift+click picks a range, and a bar acts on them all. */
export function TrackList({
  tracks,
  source,
  playlist,
}: {
  tracks: TrackCard[];
  source: QueueSource;
  playlist?: { id: string; name: string };
}) {
  const playingId = usePlayingId();
  const kept = new Set(
    useDownloads()
      .filter((item) => item.state === "done")
      .map((item) => item.track.id),
  );
  // Picks belong to the list they were made in: another list, or another search, starts empty.
  const [picks, setPicks] = useState({ href: source.href, ids: NONE, anchor: 0 });
  const picked = picks.href === source.href ? picks.ids : NONE;
  const chosen = tracks.filter((track) => picked.has(track.id)).map((track) => track.id);
  const choosing = chosen.length > 0;
  const pick = (ids: Set<string>, anchor: number) => setPicks({ href: source.href, ids, anchor });
  const clear = () => pick(NONE, 0);
  useShortcut(choosing ? "escape" : null, clear, { description: "Annuler la sélection" });
  useShortcut(choosing ? "mod+a" : null, () => pick(new Set(tracks.map((t) => t.id)), 0), {
    description: "Tout sélectionner",
    // In the search or a playlist's name, Ctrl+A keeps selecting the text.
    allowInInput: false,
  });

  const press = (event: MouseEvent, track: TrackCard, index: number) => {
    if (!choosing && !event.ctrlKey && !event.metaKey && !event.shiftKey) {
      return playTracks(tracks, index, source);
    }
    const ids = new Set(picked);
    if (event.shiftKey && choosing) {
      const [from, to] = [picks.anchor, index].sort((a, b) => a - b);
      for (const row of tracks.slice(from, to + 1)) ids.add(row.id);
    } else if (!ids.delete(track.id)) ids.add(track.id);
    pick(ids, index);
  };

  return (
    <>
      <ol className={`m-0 flex list-none flex-col p-0 ${choosing ? "select-none" : ""}`}>
        {tracks.map((track, index) => {
          const playing = track.id === playingId;
          const on = picked.has(track.id);
          return (
            // Rows out of view skip layout and paint: a category can hold hundreds of tracks.
            <li
              key={track.id}
              className={`group flex items-center gap-0.5 rounded-[10px] pr-1 [contain-intrinsic-size:auto_56px] [content-visibility:auto] ${on ? "bg-selected" : "hover:bg-hover"}`}
            >
              <button
                type="button"
                onClick={(event) => press(event, track, index)}
                aria-current={playing ? "true" : undefined}
                aria-pressed={choosing ? on : undefined}
                className="grid h-14 min-w-0 flex-1 grid-cols-[24px_40px_minmax(0,1fr)_auto] items-center gap-4 rounded-[10px] px-3 text-left tabular-nums"
              >
                {choosing ? (
                  <span data-slot="checkbox" data-checked={on ? "" : undefined} aria-hidden="true">
                    {on && <CheckIcon size={12} weight="bold" />}
                  </span>
                ) : playing ? (
                  <PlayingWave />
                ) : (
                  <span className="text-sm leading-5 text-muted">{index + 1}</span>
                )}
                <Artwork
                  image={track.cover}
                  kind="cover"
                  seed={track.id}
                  className="size-10 !rounded-md"
                />
                <span className="flex min-w-0 flex-col">
                  <Marquee
                    text={track.title}
                    className={`text-sm leading-5 font-medium ${playing ? "text-accent-text" : ""}`}
                  />
                  <Marquee text={trackSubtitle(track)} className="text-xs leading-4 text-muted" />
                </span>
                <span className="flex min-w-11 items-center justify-end gap-2 text-sm leading-5 text-muted">
                  {track.team && <TeamMark />}
                  {kept.has(track.id) && (
                    <ArrowCircleDownIcon
                      weight="fill"
                      size={16}
                      role="img"
                      aria-label="Sur cet appareil"
                    />
                  )}
                  {formatDuration(track.durationMs)}
                </span>
              </button>
              <SaveButton track={track} quiet />
              <TrackMenu
                track={track}
                className={rowAction}
                select={() => pick(new Set(picked).add(track.id), index)}
                place={
                  playlist && {
                    ...playlist,
                    first: index === 0,
                    last: index === tracks.length - 1,
                  }
                }
              />
            </li>
          );
        })}
      </ol>
      {choosing && <SelectionBar trackIds={chosen} playlist={playlist} close={clear} />}
    </>
  );
}

/** Square covers in a grid, as on the home page. */
export function TrackGrid({ tracks, source }: { tracks: TrackCard[]; source: QueueSource }) {
  const playingId = usePlayingId();
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-5 p-0">
      {tracks.map((track, index) => (
        <li key={track.id} className="min-w-0">
          <button
            type="button"
            onClick={() => playTracks(tracks, index, source)}
            aria-current={track.id === playingId ? "true" : undefined}
            className="group flex w-full flex-col gap-2.5 text-left"
          >
            <Artwork
              image={track.cover}
              kind="cover"
              seed={track.id}
              className="aspect-square w-full !rounded-lg transition-opacity group-hover:opacity-85"
            />
            <span className="flex min-w-0 flex-col">
              <Marquee text={track.title} className="text-sm leading-5 font-medium" />
              <span className="flex min-w-0 items-center gap-1 text-muted">
                {track.team && <TeamMark />}
                <Marquee text={trackSubtitle(track)} className="min-w-0 flex-1 text-xs leading-4" />
              </span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export function ArtistList({ artists }: { artists: ArtistRow[] }) {
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {artists.map((artist) => (
        <li key={artist.id}>
          <Link
            to="/artistes/$id"
            params={{ id: artist.id }}
            className="flex h-14 items-center gap-3.5 rounded-[10px] px-3 text-text no-underline hover:bg-hover"
          >
            <Artwork
              image={artist.photo}
              kind="photo"
              seed={artist.id}
              className="size-11 flex-none"
            />
            <span className="flex min-w-0 flex-col">
              <Marquee text={artist.name} className="text-sm leading-5 font-medium" />
              <span className="text-xs leading-4 text-muted">{trackCount(artist.trackCount)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
