import { useEffect, useRef, useState, type RefObject } from "react";
import {
  ArrowsInIcon,
  ArrowsOutIcon,
  ShapesIcon,
  WaveformIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { trackSubtitle, type TrackCard } from "@ondify/shared";
import { Dialog, DialogContent, DialogTitle } from "@ui-sdk/react/dialog";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import { IconTip } from "@/components/icon-tip";
import { Marquee } from "@/components/marquee";
import { coverArt } from "@/lib/generated-art";
import { PlayButton, SkipButton } from "@/features/player/controls";
import { PlayerShortcuts } from "@/features/player/player-shortcuts";
import { playingElement } from "@/features/player/player-store";
import { createBreath } from "./analysis";
import { seedOf } from "./choose";
import { hear, rest } from "./listen";
import { paletteFrom, type Palette } from "./palette";
import { startStage, type Stage } from "./stage";

/** Palettes already read, by picture. */
const palettes = new Map<string, Palette>();

async function readPalette(url: string): Promise<Palette> {
  const known = palettes.get(url);
  if (known) return known;
  const picture = new Image();
  picture.src = url;
  await picture.decode();
  const canvas = document.createElement("canvas");
  canvas.width = 24;
  canvas.height = 24;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  context?.drawImage(picture, 0, 0, 24, 24);
  const palette = paletteFrom(context?.getImageData(0, 0, 24, 24).data ?? []);
  palettes.set(url, palette);
  return palette;
}

const round =
  "grid size-11 place-items-center rounded-full text-text-2 hover:bg-white/10 hover:text-text";

/**
 * The immersion: the song as a scene filling the screen, drawn from its cover's colours and
 * moving with what is heard. Opens over the full-screen player; Escape comes back to it.
 */
export function Immersion({ track }: { track: TrackCard }) {
  const [open, setOpen] = useState(false);
  const layer = useRef<HTMLDivElement>(null);
  const change = (next: boolean) => {
    setOpen(next);
    if (!next) rest();
  };
  return (
    <>
      <IconTip
        label="Immersion"
        onClick={() => {
          // The sound context may only start during a click.
          hear(playingElement());
          setOpen(true);
        }}
        className="grid size-10 place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text"
      >
        <WaveformIcon size={22} aria-hidden="true" />
      </IconTip>
      <Dialog open={open} onOpenChange={change}>
        <DialogContent
          ref={layer}
          initialFocus="content"
          className="!inset-0 !block !h-svh !max-h-none !w-full !translate-none !overflow-hidden !rounded-none !border-0 !bg-black !p-0 !duration-700 outline-none"
        >
          <View track={track} layer={layer} close={() => change(false)} />
        </DialogContent>
      </Dialog>
    </>
  );
}

function View({
  track,
  layer,
  close,
}: {
  track: TrackCard;
  layer: RefObject<HTMLDivElement | null>;
  close: () => void;
}) {
  // The whole immersion, for the full screen: the dialog itself cannot have it, being already
  // shown above the page.
  const room = useRef<HTMLDivElement>(null);
  const host = useRef<HTMLDivElement>(null);
  const stage = useRef<Stage | null>(null);
  const [drawn, setDrawn] = useState(true);
  const awake = useAwake(layer);
  const picture = track.cover?.url ?? coverArt(track.id);
  const [firstLook] = useState(() => ({
    palette: palettes.get(picture) ?? paletteFrom([]),
    seed: seedOf(track.id),
  }));

  useEffect(() => {
    const element = host.current;
    if (!element) return;
    const ear = hear(playingElement());
    const breath = createBreath();
    stage.current = startStage(
      element,
      {
        calm: matchMedia("(prefers-reduced-motion: reduce)").matches,
        look: firstLook,
        listen: (dt, bands) =>
          ear?.read(dt, bands) ?? breath(playingElement()?.paused === false, dt, bands),
      },
      () => setDrawn(false),
    );
    return () => {
      stage.current?.stop();
      stage.current = null;
    };
  }, [firstLook]);

  useEffect(() => {
    let current = true;
    readPalette(picture)
      .catch(() => paletteFrom([]))
      .then((palette) => {
        if (current) stage.current?.song({ palette, seed: seedOf(track.id) });
      });
    return () => {
      current = false;
    };
  }, [picture, track.id]);

  const skip = () => stage.current?.skip();
  useShortcut(drawn ? "t" : null, skip, { description: "Changer de scène", layer });

  return (
    <div ref={room} className="absolute inset-0 bg-black">
      <DialogTitle className="sr-only">Immersion, {track.title}</DialogTitle>
      <PlayerShortcuts layer={layer} panels={false} />
      {drawn ? (
        <div
          ref={host}
          aria-hidden="true"
          className={`absolute inset-0 ${awake ? "" : "cursor-none"}`}
        />
      ) : (
        <img
          src={picture}
          alt=""
          aria-hidden="true"
          className="absolute -inset-[20%] size-[140%] max-w-none object-cover opacity-60 blur-[120px]"
        />
      )}
      <div
        data-awake={awake ? "" : undefined}
        className="pointer-events-none absolute inset-0 flex flex-col justify-between opacity-0 transition-opacity duration-500 data-awake:pointer-events-auto data-awake:opacity-100 motion-reduce:transition-none"
      >
        <div className="flex justify-between bg-linear-to-b from-black/45 to-transparent p-3 pb-12 md:p-5 md:pb-16">
          <IconTip
            label="Quitter l'immersion"
            aria-keyshortcuts="Escape"
            onClick={close}
            className={round}
          >
            <XIcon size={22} aria-hidden="true" />
          </IconTip>
          <div className="flex gap-2">
            {drawn && (
              <IconTip
                label="Changer de scène"
                aria-keyshortcuts="T"
                onClick={skip}
                className={round}
              >
                <ShapesIcon size={22} aria-hidden="true" />
              </IconTip>
            )}
            <FullScreen room={room} layer={layer} />
          </div>
        </div>
        <div className="flex flex-col items-center gap-5 bg-linear-to-t from-black/55 to-transparent px-6 pt-20 pb-8 md:flex-row md:items-end md:justify-between md:px-10 md:pb-10">
          <div className="flex w-full min-w-0 flex-col gap-1 md:max-w-[min(560px,50%)]">
            <Marquee
              text={track.title}
              auto
              className="text-2xl leading-8 font-medium md:text-[32px] md:leading-10"
            />
            <Marquee text={trackSubtitle(track)} auto className="text-base leading-6 text-text-2" />
          </div>
          <div className="flex flex-none items-center gap-4">
            <SkipButton to="previous" size="medium" />
            <PlayButton size="medium" />
            <SkipButton to="next" size="medium" />
          </div>
        </div>
      </div>
    </div>
  );
}

/**
 * The controls show while the listener moves, touches or types, and step back after a few quiet
 * seconds, with the pointer, to leave the scene alone. A pointer resting on them, or the keyboard
 * in them, keeps them.
 */
function useAwake(layer: RefObject<HTMLElement | null>) {
  const [awake, setAwake] = useState(true);
  useEffect(() => {
    const element = layer.current;
    if (!element) return;
    let timer = 0;
    const sleep = () => {
      if (element.querySelector("button:hover, :focus-visible"))
        timer = window.setTimeout(sleep, 3000);
      else setAwake(false);
    };
    const wake = () => {
      setAwake(true);
      window.clearTimeout(timer);
      timer = window.setTimeout(sleep, 3000);
    };
    const events = ["pointermove", "pointerdown", "keydown"] as const;
    for (const type of events) element.addEventListener(type, wake);
    wake();
    return () => {
      window.clearTimeout(timer);
      for (const type of events) element.removeEventListener(type, wake);
    };
  }, [layer]);
  return awake;
}

/** The whole screen for the immersion, where the browser allows it (F). */
function FullScreen({
  room,
  layer,
}: {
  room: RefObject<HTMLElement | null>;
  layer: RefObject<HTMLElement | null>;
}) {
  const [full, setFull] = useState(false);
  const allowed = document.fullscreenEnabled;
  const toggle = () => {
    if (document.fullscreenElement) void document.exitFullscreen();
    // Refused without a fresh gesture or by the page's settings: the button then does nothing.
    else void room.current?.requestFullscreen().catch(() => {});
  };
  useShortcut(allowed ? "f" : null, toggle, { description: "Plein écran", layer });
  useEffect(() => {
    const follow = () => setFull(document.fullscreenElement !== null);
    document.addEventListener("fullscreenchange", follow);
    return () => {
      document.removeEventListener("fullscreenchange", follow);
      if (document.fullscreenElement) void document.exitFullscreen();
    };
  }, []);
  if (!allowed) return null;
  const Icon = full ? ArrowsInIcon : ArrowsOutIcon;
  return (
    <IconTip
      label={full ? "Quitter le plein écran" : "Plein écran"}
      aria-keyshortcuts="F"
      onClick={toggle}
      className={round}
    >
      <Icon size={22} aria-hidden="true" />
    </IconTip>
  );
}
