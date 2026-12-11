import { Link, createFileRoute, getRouteApi } from "@tanstack/react-router";
import { PauseIcon, PlayIcon, QuotesIcon } from "@phosphor-icons/react/ssr";
import {
  formatDuration,
  isAdmin,
  trackCount,
  trackSubtitle,
  type PlaylistRow,
} from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { Marquee } from "@/components/marquee";
import { quietButton } from "@/components/quiet-button";
import { PlaylistCover } from "@/features/collection/playlist-cover";
import { CategoryGrid, GenreGrid } from "@/features/listen/category-art";
import { Section, sectionTitle, seeAll as seeAllLink } from "@/features/listen/section";
import { ArtistList, TrackGrid, TrackList } from "@/features/listen/track-list";
import { currentTrack, setExpanded, togglePlay, usePlayer } from "@/features/player/player-store";
import { getHome } from "@/server/listen.functions";

export const Route = createFileRoute("/_app/_listen/")({
  head: () => ({ meta: [{ title: "Accueil · Ondify" }] }),
  loader: () => getHome(),
  component: HomePage,
});

const layout = getRouteApi("/_app/_listen");

const seeAll = "text-sm leading-5 text-muted no-underline hover:text-text";

/** The last listening, kept on this device: where the person left it. */
function Resume() {
  const track = usePlayer(currentTrack);
  const playing = usePlayer((s) => s.playing);
  const position = usePlayer((s) => s.position);
  if (!track) return null;
  const Icon = playing ? PauseIcon : PlayIcon;
  return (
    <section aria-labelledby="resume-title" className="flex flex-wrap items-end gap-8">
      <Artwork
        image={track.cover}
        kind="cover"
        seed={track.id}
        className="size-[min(232px,100%)] !rounded-xl shadow-[0_24px_60px_rgb(0_0_0/0.45)] max-sm:size-40"
      />
      <div className="flex min-w-0 flex-[1_1_320px] flex-col gap-2 pb-1">
        <span className="text-sm leading-5 text-text-2">
          {playing ? "En cours" : "Reprendre là où tu t'es arrêté"}
        </span>
        <p
          id="resume-title"
          className="m-0 line-clamp-2 text-[32px] leading-10 font-medium tracking-[-0.01em] md:text-[40px] md:leading-[48px]"
        >
          {track.title}
        </p>
        <p className="m-0 text-sm leading-5 text-muted tabular-nums">
          {trackSubtitle(track)} · {formatDuration(track.durationMs)}
          {!playing && position > 0 && ` · arrêté à ${formatDuration(position * 1000)}`}
        </p>
        <div className="mt-4 flex flex-wrap gap-3">
          <button
            type="button"
            onClick={togglePlay}
            className="inline-flex h-11 items-center gap-2.5 rounded-[10px] bg-text pr-5 pl-4 text-sm font-medium text-bg hover:opacity-90"
          >
            <Icon weight="fill" size={16} aria-hidden="true" />
            {playing ? "Pause" : "Reprendre"}
          </button>
          <button type="button" onClick={() => setExpanded(true)} className={`${quietButton} h-11`}>
            <QuotesIcon size={18} aria-hidden="true" />
            Lire les paroles
          </button>
        </div>
      </div>
    </section>
  );
}

/** The other members' shared playlists, each opened by its card. */
function SharedPlaylists({ playlists }: { playlists: PlaylistRow[] }) {
  return (
    <ul className="m-0 grid list-none grid-cols-[repeat(auto-fill,minmax(140px,1fr))] gap-5 p-0">
      {playlists.map((playlist) => (
        <li key={playlist.id} className="min-w-0">
          <Link
            to="/playlists/$id"
            params={{ id: playlist.id }}
            className="group flex flex-col gap-2.5 text-text no-underline"
          >
            <PlaylistCover
              playlist={playlist}
              covers={playlist.covers}
              className="aspect-square w-full !rounded-lg transition-opacity group-hover:opacity-85"
            />
            <span className="flex min-w-0 flex-col">
              <Marquee text={playlist.name} className="text-sm leading-5 font-medium" />
              <Marquee text={playlist.owner ?? ""} className="text-xs leading-4 text-muted" />
            </span>
          </Link>
        </li>
      ))}
    </ul>
  );
}

function HomePage() {
  const { recent, picks, ai, categories, genres, artists, shared } = Route.useLoaderData();
  const { viewer } = layout.useRouteContext();

  if (recent.length === 0) {
    return (
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Accueil</h1>
        <p className="m-0 max-w-[480px] text-sm leading-5 text-muted">
          {isAdmin(viewer.role)
            ? "Rien à écouter pour l'instant. Les morceaux que tu importeras apparaîtront ici dès que leur fiche sera remplie."
            : "Rien à écouter pour l'instant. Les morceaux apparaîtront ici dès qu'ils seront ajoutés."}
        </p>
      </div>
    );
  }

  return (
    <>
      <h1 className="sr-only">Accueil</h1>
      <Resume />
      {picks && (
        <Section
          id="picks"
          title={picks.name}
          more={
            <Link to="/categories/$id" params={{ id: picks.id }} className={seeAllLink}>
              Tout voir
            </Link>
          }
        >
          <TrackGrid
            tracks={picks.tracks}
            source={{ label: picks.name, href: `/categories/${picks.id}` }}
          />
        </Section>
      )}
      <section aria-labelledby="recent-title" className="flex flex-col gap-4">
        <h2 id="recent-title" className={sectionTitle}>
          Ajoutés récemment
        </h2>
        <TrackGrid tracks={recent} source={{ label: "Ajoutés récemment", href: "/" }} />
      </section>
      {shared.length > 0 && (
        <Section id="shared" title="Partagées par tes proches">
          <SharedPlaylists playlists={shared} />
        </Section>
      )}
      {categories.length > 0 && (
        <Section
          id="categories"
          title="Catégories"
          more={
            <Link to="/bibliotheque" search={{ type: "categories" }} className={seeAllLink}>
              Tout voir
            </Link>
          }
        >
          <CategoryGrid categories={categories} />
        </Section>
      )}
      {genres.length > 0 && (
        <Section
          id="genres"
          title="Genres"
          more={
            <Link to="/genres" className={seeAllLink}>
              Tout voir
            </Link>
          }
        >
          <GenreGrid genres={genres} />
        </Section>
      )}
      <div className="flex flex-wrap gap-10">
        {ai && (
          <section
            aria-labelledby="ai-title"
            className="flex min-w-0 flex-[2_1_480px] flex-col gap-3"
          >
            <div className="flex items-baseline gap-3">
              <h2 id="ai-title" className={sectionTitle}>
                Catégorie IA
              </h2>
              <span className="text-sm leading-5 text-muted">{trackCount(ai.trackCount)}</span>
              <Link to="/categories/$id" params={{ id: ai.id }} className={`${seeAll} ml-auto`}>
                Tout voir
              </Link>
            </div>
            <TrackList
              tracks={ai.tracks}
              source={{ label: "Catégorie IA", href: `/categories/${ai.id}` }}
            />
          </section>
        )}
        {artists.length > 0 && (
          <section
            aria-labelledby="artists-title"
            className="flex min-w-0 flex-[1_1_260px] flex-col gap-3"
          >
            <div className="flex items-baseline justify-between gap-4">
              <h2 id="artists-title" className={sectionTitle}>
                Artistes
              </h2>
              <Link to="/bibliotheque" search={{ type: "artists" }} className={seeAllLink}>
                Tout voir
              </Link>
            </div>
            <ArtistList artists={artists} />
          </section>
        )}
      </div>
    </>
  );
}
