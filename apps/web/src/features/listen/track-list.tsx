import { Link } from "@tanstack/react-router";
import { CheckCircleIcon } from "@phosphor-icons/react/ssr";
import { formatDuration, trackSubtitle, type ArtistRow, type TrackCard } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { OriginLink } from "@/features/discover/origin-link";
import { useDownloads } from "@/features/offline/downloads";
import { currentTrack, playTracks, usePlayer, warmTrack } from "@/features/player/player-store";
import { PlayingWave } from "@/features/player/playing-wave";
import type { QueueSource } from "@/features/player/queue";

const usePlayingId = () => usePlayer((s) => currentTrack(s)?.id ?? null);

/** Numbered rows; pressing one plays the list from there. */
export function TrackList({ tracks, source }: { tracks: TrackCard[]; source: QueueSource }) {
  const playingId = usePlayingId();
  const kept = new Set(
    useDownloads()
      .filter((item) => item.state === "done")
      .map((item) => item.track.id),
  );
  return (
    <ol className="m-0 flex list-none flex-col p-0">
      {tracks.map((track, index) => {
        const playing = track.id === playingId;
        return (
          // Rows out of view skip layout and paint: a category can hold hundreds of tracks.
          <li
            key={track.id}
            className="flex items-center gap-1 [contain-intrinsic-size:auto_56px] [content-visibility:auto]"
          >
            <button
              type="button"
              onClick={() => playTracks(tracks, index, source)}
              onPointerEnter={() => warmTrack(track)}
              onFocus={() => warmTrack(track)}
              aria-current={playing ? "true" : undefined}
              className="grid h-14 min-w-0 flex-1 grid-cols-[24px_40px_minmax(0,1fr)_auto] items-center gap-4 rounded-[10px] px-3 text-left tabular-nums hover:bg-hover"
            >
              {playing ? (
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
                <span
                  className={`truncate text-sm leading-5 font-medium ${playing ? "text-accent-text" : ""}`}
                >
                  {track.title}
                </span>
                <span className="truncate text-xs leading-4 text-muted">
                  {trackSubtitle(track)}
                </span>
              </span>
              <span className="flex min-w-11 items-center justify-end gap-2 text-sm leading-5 text-muted">
                {kept.has(track.id) && (
                  <CheckCircleIcon
                    weight="fill"
                    size={16}
                    role="img"
                    aria-label="Sur cet appareil"
                  />
                )}
                {formatDuration(track.durationMs)}
              </span>
            </button>
            {track.origin && <OriginLink origin={track.origin} title={track.title} />}
          </li>
        );
      })}
    </ol>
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
              <span className="truncate text-sm leading-5 font-medium">{track.title}</span>
              <span className="truncate text-xs leading-4 text-muted">{trackSubtitle(track)}</span>
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

export const trackCount = (count: number) => (count === 1 ? "1 morceau" : `${count} morceaux`);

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
              <span className="truncate text-sm leading-5 font-medium">{artist.name}</span>
              <span className="text-xs leading-4 text-muted">{trackCount(artist.trackCount)}</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
