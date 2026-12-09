import { Link } from "@tanstack/react-router";
import { PlayIcon } from "@phosphor-icons/react/ssr";
import { trackSubtitle, type ArtistRow, type SearchPage } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { Marquee } from "@/components/marquee";
import { playTracks } from "@/features/player/player-store";
import type { QueueSource } from "@/features/player/queue";

const bestCard =
  "group relative flex w-full flex-col gap-5 rounded-2xl bg-surface p-5 text-left text-text no-underline hover:bg-hover";
const bestName = "text-[28px] leading-[34px] font-medium";

/** The one result that is clearly what was typed: the artist, or the track. */
export function BestResult({
  best,
  tracks,
  source,
}: {
  best: NonNullable<SearchPage["best"]>;
  tracks: SearchPage["tracks"];
  source: QueueSource;
}) {
  if ("artist" in best) {
    const { artist } = best;
    return (
      <Link to="/artistes/$id" params={{ id: artist.id }} className={bestCard}>
        <Artwork image={artist.photo} kind="photo" seed={artist.id} className="size-24" />
        <span className="flex min-w-0 flex-col gap-1">
          <Marquee text={artist.name} className={bestName} />
          <span className="text-sm leading-5 text-text-2">Artiste</span>
        </span>
      </Link>
    );
  }
  const { track } = best;
  return (
    <button
      type="button"
      // The results go on after it, as when a row is played.
      onClick={() => playTracks(tracks, Math.max(0, tracks.indexOf(track)), source)}
      aria-label={`Écouter « ${track.title} »`}
      className={bestCard}
    >
      <Artwork image={track.cover} kind="cover" seed={track.id} className="size-24 !rounded-lg" />
      <span className="flex min-w-0 flex-col gap-1 pr-14">
        <Marquee text={track.title} className={bestName} />
        <Marquee
          text={`Morceau · ${trackSubtitle(track)}`}
          className="text-sm leading-5 text-text-2"
        />
      </span>
      <span
        aria-hidden="true"
        className="absolute right-5 bottom-5 grid size-12 place-items-center rounded-full bg-text text-bg transition-transform group-hover:scale-105 motion-reduce:transition-none"
      >
        <PlayIcon weight="fill" size={20} />
      </span>
    </button>
  );
}

/** Round portraits in a grid, as music apps show artists. */
export function ArtistCards({ artists }: { artists: ArtistRow[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(132px,1fr))] gap-5 p-0">
      {artists.map((artist) => (
        <li key={artist.id} className="min-w-0">
          <Link
            to="/artistes/$id"
            params={{ id: artist.id }}
            className="group flex flex-col gap-3 rounded-xl text-text no-underline"
          >
            <Artwork
              image={artist.photo}
              kind="photo"
              seed={artist.id}
              className="aspect-square w-full transition-opacity group-hover:opacity-85"
            />
            <span className="flex min-w-0 flex-col">
              <Marquee text={artist.name} className="text-sm leading-5 font-medium" />
              <span className="truncate text-xs leading-4 text-muted">Artiste</span>
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}
