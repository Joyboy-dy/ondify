import { useRef } from "react";
import { useNavigate } from "@tanstack/react-router";
import { CaretDownIcon, XIcon } from "@phosphor-icons/react/ssr";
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
import { IconTip } from "@/components/icon-tip";
import { SaveButton } from "@/features/collection/save-button";
import { TrackMenu } from "@/features/collection/track-menu";
import { DownloadTrack } from "@/features/offline/download-buttons";
import { PanelToggles, PlayButton, SeekBar, SkipButton, Transport, Volume } from "./controls";
import {
  changeVolume,
  closePlayer,
  currentTrack,
  seekBy,
  setExpanded,
  toggleLyrics,
  toggleMute,
  togglePlay,
  toggleQueue,
  usePlayer,
} from "./player-store";
import { Marquee } from "@/components/marquee";
import { LyricsPanel } from "./lyrics-panel";
import { slideToClose } from "./slide-to-close";
import { QueuePanel } from "./queue-panel";

/** The button the keyboard reached: Space must press it. One just clicked keeps the focus without
 *  the ring, and then Space means play or pause, as in music apps. */
const PRESSABLE =
  "button, [role=button], [role=checkbox], [role=switch], [role=radio], [role=tab], [role=menuitem], [role=option], summary";
const keyboardButton = () =>
  !!document.activeElement?.closest(PRESSABLE)?.matches(":focus-visible");

/** Play or pause from the keyboard. A button left focused by a click lets go of the focus first,
 *  to its dialog when there is one, so its own Space press does not follow. */
function spaceToPlay() {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.closest(PRESSABLE)) {
    const dialog = focused.closest<HTMLElement>("[role=dialog]");
    if (dialog) dialog.focus({ preventScroll: true });
    else focused.blur();
  }
  togglePlay();
}

/** Space, ← → ↑ ↓, L, Q and M. Inside the full-screen player they belong to its layer. */
function PlayerShortcuts({ layer }: { layer?: React.RefObject<HTMLElement | null> }) {
  const ready = usePlayer((s) => s.queue !== null);
  const keys = (key: string) => (ready ? key : null);
  useShortcut(keys("space"), spaceToPlay, {
    description: "Lecture ou pause",
    layer,
    when: () => !keyboardButton(),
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
  useShortcut(keys("arrowup"), () => changeVolume(0.05), {
    description: "Monter le son",
    repeat: true,
    layer,
  });
  useShortcut(keys("arrowdown"), () => changeVolume(-0.05), {
    description: "Baisser le son",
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
      <Marquee text={track.title} auto className="text-sm leading-5 font-medium" />
      {error ? (
        <span role="alert" className="truncate text-xs leading-4 text-danger">
          {error}
        </span>
      ) : (
        <Marquee text={trackSubtitle(track)} auto className="text-xs leading-4 text-muted" />
      )}
    </div>
  );
}

/** A hairline of progress under the compact bar, where the seek bar has no room. */
function MiniProgress() {
  const percent = usePlayer((s) => (s.duration ? (s.position / s.duration) * 100 : 0));
  return (
    <span
      aria-hidden="true"
      className="absolute inset-x-3 bottom-0 h-0.5 overflow-hidden rounded-full bg-line"
    >
      <span className="block h-full bg-accent-text" style={{ width: `${percent}%` }} />
    </span>
  );
}

/** The cover and the title open the full-screen player; "Enregistrer" follows the title. */
function OpenPlayer({ track, cover }: { track: TrackCard; cover: string }) {
  return (
    <button
      type="button"
      onClick={() => setExpanded(true)}
      aria-label={`Ouvrir le lecteur, ${track.title}`}
      className="flex min-w-0 items-center gap-3 rounded-lg text-left"
    >
      <Artwork image={track.cover} kind="cover" seed={track.id} className={`flex-none ${cover}`} />
      <TrackLines track={track} />
    </button>
  );
}

/**
 * The floating glass bar: follows the listener from page to page. On a computer it sits under the
 * pages, beside the sidebar (see side-panel.ts), so the sidebar keeps its height; on a phone it
 * sits above the tab bar. A finger closes it by sliding it down (slide-to-close.ts).
 */
export function PlayerBar() {
  const track = usePlayer(currentTrack);
  if (!track) return null;
  return (
    <>
      <div
        ref={slideToClose}
        role="region"
        aria-label="Lecteur"
        className="group/bar glass fixed touch-none inset-x-2 bottom-[calc(8px+var(--nav-space))] z-30 rounded-xl shadow-[0_16px_48px_rgb(0_0_0/0.35)] md:right-3 md:bottom-3 md:left-[288px] md:rounded-2xl"
      >
        <PlayerShortcuts />
        <div className="relative flex h-14 items-center gap-1 px-2 lg:hidden">
          <div className="flex min-w-0 flex-1 items-center gap-1">
            <OpenPlayer track={track} cover="size-10 !rounded-md" />
            <SaveButton track={track} />
          </div>
          <PlayButton size="small" />
          <span className="hidden sm:contents">
            <SkipButton to="next" size="small" />
          </span>
          <MiniProgress />
        </div>
        <div className="hidden h-[72px] grid-cols-[minmax(180px,1fr)_minmax(0,520px)_minmax(180px,1fr)] items-center gap-4 px-3 lg:grid">
          <div className="flex min-w-0 items-center gap-2">
            <OpenPlayer track={track} cover="size-12 !rounded-lg" />
            <SaveButton track={track} />
          </div>
          <div className="flex min-w-0 flex-col items-center gap-0.5">
            <div className="flex items-center gap-1.5">
              <Transport size="small" />
            </div>
            <SeekBar />
          </div>
          <div className="flex items-center justify-end">
            <PanelToggles size="small" />
            <Volume size="small" />
          </div>
        </div>
        <CloseBubble />
      </div>
      <FullPlayer />
    </>
  );
}

/**
 * Closing waits outside the bar, just above its corner. With a mouse, it shows while the pointer is
 * on the bar or the keyboard is in it, and lingers a moment so the pointer can reach it; its padding
 * bridges the gap. A touch screen closes by sliding the bar down: there the button is only read
 * aloud, and shows when a keyboard reaches it.
 */
function CloseBubble() {
  return (
    <div className="absolute right-3 bottom-full pb-2 transition-[opacity,visibility] duration-150 group-focus-within/bar:visible group-focus-within/bar:opacity-100 group-focus-within/bar:delay-0 group-hover/bar:visible group-hover/bar:opacity-100 group-hover/bar:delay-0 motion-reduce:transition-none [@media(hover:hover)]:invisible [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:delay-300 [@media(hover:none)]:not-focus-within:sr-only">
      <IconTip
        label="Fermer le lecteur"
        onClick={closePlayer}
        className="glass grid size-8 place-items-center rounded-full text-text-2 shadow-[0_8px_24px_rgb(0_0_0/0.35)] hover:text-text"
      >
        <XIcon size={16} aria-hidden="true" />
      </IconTip>
    </div>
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
      {/* Focus starts on the sheet, not on "Réduire": Space then plays instead of closing it. */}
      <DrawerContent
        ref={sheet}
        initialFocus="content"
        className="player-sheet relative flex h-svh w-full flex-col overflow-hidden bg-bg text-text outline-none"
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
            <div className="flex items-start gap-1">
              <div className="flex min-w-0 flex-1 flex-col gap-1">
                <DrawerTitle className="m-0 text-2xl leading-8 font-medium md:text-[28px] md:leading-[34px]">
                  <Marquee text={track.title} auto />
                </DrawerTitle>
                <Marquee
                  text={trackSubtitle(track)}
                  auto
                  className="text-sm leading-5 text-text-2"
                />
              </div>
              <SaveButton track={track} size={24} className="!size-10" />
              <TrackMenu track={track} className="!size-10" />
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
