import { createFileRoute } from "@tanstack/react-router";
import { WifiSlashIcon, XIcon } from "@phosphor-icons/react/ssr";
import { formatBytes, trackCount, trackSubtitle } from "@ondify/shared";
import { Artwork } from "@/components/artwork";
import { Marquee } from "@/components/marquee";
import { type Download, removeDownloads, useDownloads } from "@/features/offline/downloads";
import { currentTrack, playTracks, usePlayer } from "@/features/player/player-store";
import { PlayingWave } from "@/features/player/playing-wave";
import { useOnline } from "@/lib/use-online";

/** What is kept on this device. Without network, every page leads here (public/sw.js). */
export const Route = createFileRoute("/_app/_listen/hors-ligne")({
  head: () => ({ meta: [{ title: "Hors ligne · Ondify" }] }),
  component: OfflinePage,
});

const SOURCE = { label: "Hors ligne", href: "/hors-ligne" };

function OfflinePage() {
  const items = useDownloads();
  const online = useOnline();
  const kept = items.filter((item) => item.state === "done");
  const bytes = kept.reduce((total, item) => total + item.bytes, 0);
  return (
    <>
      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Hors ligne</h1>
        <p className="m-0 text-sm leading-5 text-muted">
          {kept.length === 0
            ? "Rien sur cet appareil pour l'instant."
            : `${trackCount(kept.length)} · ${formatBytes(bytes)} sur cet appareil`}
        </p>
      </div>
      {!online && (
        <p
          role="status"
          className="m-0 -mt-4 flex items-center gap-2.5 text-sm leading-5 text-text-2"
        >
          <WifiSlashIcon size={20} aria-hidden="true" className="flex-none" />
          Pas de réseau. Tout ce qui est ici se lit quand même.
        </p>
      )}
      {items.length === 0 ? (
        <p className="m-0 max-w-[60ch] text-sm leading-6 text-text-2">
          Télécharge le morceau qui joue depuis le lecteur, ou une catégorie entière depuis sa page
          : tu l'écouteras ici, même sans réseau.
        </p>
      ) : (
        <>
          <OfflineList items={items} online={online} />
          <p className="m-0 text-xs leading-4 text-muted">
            Ces morceaux restent sur cet appareil jusqu'à ce que tu les retires ou que tu te
            déconnectes.
          </p>
        </>
      )}
    </>
  );
}

function OfflineList({ items, online }: { items: Download[]; online: boolean }) {
  const playingId = usePlayer((s) => currentTrack(s)?.id ?? null);
  const playable = items.filter((item) => item.state === "done").map((item) => item.track);
  return (
    <ul className="m-0 flex list-none flex-col p-0">
      {items.map(({ track, state }) => {
        const playing = track.id === playingId;
        const lines = (
          <span className="flex min-w-0 flex-col">
            <Marquee
              text={track.title}
              className={`text-sm leading-5 font-medium ${playing ? "text-accent-text" : ""} ${state === "done" ? "" : "text-muted"}`}
            />
            <Marquee
              text={
                state === "done"
                  ? trackSubtitle(track)
                  : online
                    ? "Téléchargement en cours"
                    : "Reprendra au retour du réseau"
              }
              className="text-xs leading-4 text-muted"
            />
          </span>
        );
        const cover = (
          <Artwork
            image={track.cover}
            kind="cover"
            seed={track.id}
            className="size-10 !rounded-md"
          />
        );
        return (
          <li key={track.id} className="flex items-center gap-2">
            {state === "done" ? (
              <button
                type="button"
                onClick={() => playTracks(playable, playable.indexOf(track), SOURCE)}
                aria-current={playing ? "true" : undefined}
                className="grid h-14 min-w-0 flex-1 grid-cols-[40px_minmax(0,1fr)_24px] items-center gap-4 rounded-[10px] px-3 text-left hover:bg-hover"
              >
                {cover}
                {lines}
                {playing && <PlayingWave />}
              </button>
            ) : (
              <div className="grid h-14 min-w-0 flex-1 grid-cols-[40px_minmax(0,1fr)] items-center gap-4 px-3 opacity-70">
                {cover}
                {lines}
              </div>
            )}
            <button
              type="button"
              onClick={() => void removeDownloads([track.id])}
              aria-label={`Retirer ${track.title} de l'appareil`}
              className="grid size-10 flex-none place-items-center rounded-[10px] border-0 bg-transparent text-muted hover:bg-hover hover:text-text"
            >
              <XIcon size={18} aria-hidden="true" />
            </button>
          </li>
        );
      })}
    </ul>
  );
}
