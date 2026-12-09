import { useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CaretDownIcon } from "@phosphor-icons/react/ssr";
import { trackSubtitle, type TrackCard } from "@ondify/shared";
import {
  Drawer,
  DrawerBackdrop,
  DrawerClose,
  DrawerContent,
  DrawerTitle,
} from "@ui-sdk/react/drawer";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { Artwork } from "@/components/artwork";
import { OriginCredit } from "@/features/discover/origin-link";
import { DownloadTrack } from "@/features/offline/download-buttons";
import { CloseButton, PanelToggles, PlayButton, SeekBar, Transport, Volume } from "./controls";
import {
  currentTrack,
  seekBy,
  setExpanded,
  toggleLyrics,
  toggleMute,
  togglePlay,
  toggleQueue,
  usePlayer,
} from "./player-store";
import { LyricsPanel } from "./lyrics-panel";
import { QueuePanel } from "./queue-panel";

/** Space, ← →, L, Q and M. Inside the full-screen player they belong to its layer. */
function PlayerShortcuts({ layer }: { layer?: React.RefObject<HTMLElement | null> }) {
  const ready = usePlayer((s) => s.queue !== null);
  const keys = (key: string) => (ready ? key : null);
  useShortcut(keys("space"), togglePlay, {
    description: "Lecture ou pause",
    layer,
    // Space on a focused button presses that button.
    when: () => !document.activeElement?.closest("button"),
  });
  useShortcut(keys("arrowleft"), () => seekBy(-5), {
    description: "Reculer de 5 secondes",
    repeat: true,
    layer,
  });
  useShortcut(keys("arrowright"), () => seekBy(5), {
    description: "Avancer de 5 secondes",
    repeat: true,
    layer,
  });
  useShortcut(keys("l"), toggleLyrics, { description: "Paroles", layer });
  useShortcut(keys("q"), toggleQueue, { description: "À suivre", layer });
  useShortcut(keys("m"), toggleMute, { description: "Couper ou remettre le son", layer });
  return null;
}

function TrackLines({ track }: { track: TrackCard }) {
  const error = usePlayer((s) => s.error);
  return (
    <div className="flex min-w-0 flex-col">
      <span className="truncate text-sm leading-5 font-medium">{track.title}</span>
      {error ? (
        <span role="alert" className="truncate text-xs leading-4 text-danger">
          {error}
        </span>
      ) : (
        <span className="truncate text-xs leading-4 text-muted">{trackSubtitle(track)}</span>
      )}
    </div>
  );
}

/** A hairline of progress under the phone bar, where the seek bar has no room. */
function MiniProgress() {
  const percent = usePlayer((s) => (s.duration ? (s.position / s.duration) * 100 : 0));
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-4 bottom-0 h-0.5 overflow-hidden rounded-full bg-line"
    >
      <span className="block h-full bg-accent-text" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** The floating glass bar: follows the listener from page to page. */
export function PlayerBar() {
  const track = usePlayer(currentTrack);
  if (!track) return null;
  return (
    <>
      <div
        role="region"
        aria-label="Lecteur"
        className="glass fixed inset-x-3 bottom-3 z-30 rounded-2xl px-3 py-2.5 shadow-[0_16px_48px_rgb(0_0_0/0.35)] md:inset-x-4 md:bottom-4 md:px-4 md:py-3"
      >
        <PlayerShortcuts />
        <div className="flex items-center gap-3 md:hidden">
          <button
            type="button"
            onClick={() => setExpanded(true)}
            aria-label={`Ouvrir le lecteur, ${track.title}`}
            className="flex min-w-0 flex-1 items-center gap-3 text-left"
          >
            <Artwork
              image={track.cover}
              kind="cover"
              seed={track.id}
              className="size-11 flex-none !rounded-lg"
            />
            <TrackLines track={track} />
          </button>
          <PlayButton size="small" />
          <CloseButton />
          <MiniProgress />
        </div>
        <div className="hidden flex-wrap items-center gap-x-6 gap-y-2 md:flex">
          <div className="flex min-w-0 flex-[1_1_200px] items-center gap-3">
            <button
              type="button"
              onClick={() => setExpanded(true)}
              aria-label="Ouvrir le lecteur"
              className="flex-none rounded-lg"
            >
              <Artwork
                image={track.cover}
                kind="cover"
                seed={track.id}
                className="size-13 !rounded-lg"
              />
            </button>
            <TrackLines track={track} />
          </div>
          <div className="flex flex-[2_1_360px] flex-col items-center gap-1">
            <div className="flex items-center gap-2">
              <Transport size="small" />
            </div>
            <SeekBar />
          </div>
          <div className="flex flex-[1_1_200px] items-center justify-end gap-1">
            <DownloadTrack track={track} />
            <PanelToggles />
            <Volume />
            <CloseButton />
          </div>
        </div>
      </div>
      <FullPlayer />
    </>
  );
}

function FullPlayer() {
  const expanded = usePlayer((s) => s.expanded);
  const queueOpen = usePlayer((s) => s.queueOpen);
  const track = usePlayer(currentTrack);
  const source = usePlayer((s) => s.queue?.source ?? null);
  const sheet = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  if (!track || !source) return null;

  return (
    <Drawer open={expanded} onOpenChange={setExpanded}>
      <DrawerBackdrop className="bg-black/40" />
      <DrawerContent
        ref={sheet}
        className="player-sheet relative flex h-svh w-full flex-col overflow-hidden bg-bg text-text"
      >
        <PlayerShortcuts layer={sheet} />
        {track.cover && (
          <img
            src={track.cover.url}
            alt=""
            aria-hidden="true"
            className="pointer-events-none absolute -inset-[20%] size-[140%] max-w-none object-cover opacity-50 blur-[120px]"
          />
        )}
        <div aria-hidden="true" className="absolute inset-0 bg-bg/50" />

        <header className="relative flex items-center gap-3 px-4 pt-3 md:px-6 md:pt-4">
          <DrawerClose
            aria-label="Réduire le lecteur"
            aria-keyshortcuts="Escape"
            className="grid size-10 place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text"
          >
            <CaretDownIcon size={22} aria-hidden="true" />
          </DrawerClose>
          <div className="flex min-w-0 flex-col max-md:flex-1 max-md:items-center">
            <span className="text-xs leading-4 text-text-2">Lecture depuis</span>
            <a
              href={source.href}
              onClick={(event) => {
                if (event.metaKey || event.ctrlKey || event.shiftKey) return;
                event.preventDefault();
                setExpanded(false);
                void navigate({ href: source.href });
              }}
              className="truncate text-sm leading-5 font-medium text-text no-underline hover:underline"
            >
              {source.label}
            </a>
          </div>
          <span aria-hidden="true" className="size-10 md:hidden" />
        </header>

        <div className="relative flex min-h-0 flex-1 flex-col gap-6 overflow-y-auto px-6 pt-5 pb-6 md:flex-row md:gap-12 md:overflow-hidden md:pt-8 md:pr-6 md:pl-12">
          <section
            aria-label="Morceau"
            className="flex flex-col gap-5 md:w-[min(400px,32vw)] md:flex-none"
          >
            <Artwork
              image={track.cover}
              kind="cover"
              seed={track.id}
              className="aspect-square w-full max-w-[400px] self-center !rounded-2xl shadow-[0_24px_44px_rgb(0_0_0/0.4)] md:self-auto"
            />
            <div className="flex flex-col gap-1">
              <DrawerTitle className="m-0 text-2xl leading-8 font-medium md:text-[28px] md:leading-[34px]">
                {track.title}
              </DrawerTitle>
              <p className="m-0 text-sm leading-5 text-text-2">{trackSubtitle(track)}</p>
              {track.origin && <OriginCredit origin={track.origin} />}
            </div>
          </section>

          {/* Phone: controls under the cover, then lyrics or "À suivre". */}
          <div className="flex flex-col gap-3 md:hidden">
            <SeekBar stacked />
            <div className="flex items-center justify-between">
              <Transport size="large" />
            </div>
            <div className="-mx-2.5 flex justify-between">
              <DownloadTrack track={track} />
              <PanelToggles lyrics={false} />
            </div>
            {queueOpen ? (
              <QueuePanel />
            ) : (
              <div className="glass rounded-2xl p-4">
                <LyricsPanel trackId={track.id} className="max-h-[50svh]" />
              </div>
            )}
          </div>

          <div className="hidden min-h-0 min-w-0 flex-1 md:flex md:flex-col">
            <LyricsPanel trackId={track.id} className="min-h-0 flex-1" />
          </div>
          {queueOpen && (
            <QueuePanel className="hidden max-h-full w-80 flex-none self-start md:flex" />
          )}
        </div>

        <div className="glass relative mx-6 mb-6 hidden flex-col gap-2.5 rounded-[20px] px-6 pt-3.5 pb-4 shadow-[0_20px_60px_rgb(0_0_0/0.35)] md:flex">
          <SeekBar />
          <div className="grid grid-cols-[1fr_auto_1fr] items-center gap-3">
            <div className="flex">
              <DownloadTrack track={track} />
            </div>
            <div className="flex items-center gap-4">
              <Transport size="medium" />
            </div>
            <div className="flex items-center justify-end gap-1">
              <PanelToggles />
              <Volume />
            </div>
          </div>
        </div>
      </DrawerContent>
    </Drawer>
  );
}
