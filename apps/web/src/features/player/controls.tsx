import { useState } from "react";
import {
  PauseIcon,
  PlayIcon,
  QueueIcon,
  QuotesIcon,
  RepeatIcon,
  RepeatOnceIcon,
  ShuffleIcon,
  SkipBackIcon,
  SkipForwardIcon,
  SpeakerHighIcon,
  SpeakerLowIcon,
  SpeakerSlashIcon,
  XIcon,
} from "@phosphor-icons/react/ssr";
import { formatDuration } from "@ondify/shared";
import {
  Slider,
  SliderControl,
  SliderIndicator,
  SliderThumb,
  SliderTrack,
} from "@ui-sdk/react/slider";
import { Toggle } from "@ui-sdk/react/toggle";
import {
  closePlayer,
  cycleRepeat,
  next,
  previous,
  seek,
  setVolume,
  toggleLyrics,
  toggleMute,
  togglePlay,
  toggleQueue,
  toggleShuffle,
  usePlayer,
} from "./player-store";

const icon =
  "grid shrink-0 place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text";
/** Shuffle and repeat light up in the accent while they are on. */
const mode = `${icon} size-10 data-pressed:text-accent-text`;
/** Lyrics and "À suivre" show their panel: pressed means open. */
const panel = `${icon} size-10 data-pressed:bg-selected data-pressed:text-text`;

const time = (seconds: number) => formatDuration(seconds * 1000);

export function PlayButton({ size }: { size: "small" | "medium" | "large" }) {
  const playing = usePlayer((s) => s.playing);
  const Icon = playing ? PauseIcon : PlayIcon;
  const box = { small: "size-10", medium: "size-14", large: "size-[68px]" }[size];
  return (
    <button
      type="button"
      onClick={togglePlay}
      aria-label={playing ? "Pause" : "Lecture"}
      aria-keyshortcuts="Space"
      className={`grid ${box} shrink-0 place-items-center rounded-full bg-text text-bg hover:opacity-90`}
    >
      <Icon weight="fill" className="size-[40%]" aria-hidden="true" />
    </button>
  );
}

export function Transport({ size }: { size: "small" | "medium" | "large" }) {
  const shuffle = usePlayer((s) => s.queue?.shuffle ?? false);
  const repeat = usePlayer((s) => s.queue?.repeat ?? "off");
  const skip = { small: "size-9", medium: "size-12", large: "size-14" }[size];
  const glyph = size === "small" ? 18 : size === "medium" ? 24 : 30;
  const RepeatGlyph = repeat === "one" ? RepeatOnceIcon : RepeatIcon;
  return (
    <>
      <Toggle
        pressed={shuffle}
        onPressedChange={toggleShuffle}
        aria-label="Lecture aléatoire"
        className={mode}
      >
        <ShuffleIcon size={size === "large" ? 22 : 20} aria-hidden="true" />
      </Toggle>
      <button
        type="button"
        onClick={previous}
        aria-label="Précédent"
        className={`${icon} ${skip} text-text`}
      >
        <SkipBackIcon weight="fill" size={glyph} aria-hidden="true" />
      </button>
      <PlayButton size={size} />
      <button
        type="button"
        onClick={next}
        aria-label="Suivant"
        className={`${icon} ${skip} text-text`}
      >
        <SkipForwardIcon weight="fill" size={glyph} aria-hidden="true" />
      </button>
      <Toggle
        pressed={repeat !== "off"}
        onPressedChange={cycleRepeat}
        aria-label={
          repeat === "one"
            ? "Répéter ce morceau"
            : repeat === "all"
              ? "Répéter la liste"
              : "Répéter"
        }
        className={mode}
      >
        <RepeatGlyph size={size === "large" ? 22 : 20} aria-hidden="true" />
      </Toggle>
    </>
  );
}

/** The part already heard is drawn as a wave, the rest as a line. Hovering shows the time aimed at. */
export function SeekBar({ stacked = false }: { stacked?: boolean }) {
  const position = usePlayer((s) => s.position);
  const duration = usePlayer((s) => s.duration);
  const [draft, setDraft] = useState<number | null>(null);
  const [aim, setAim] = useState<number | null>(null);
  const value = Math.min(draft ?? position, duration);
  const max = Math.max(duration, 1);
  const elapsed = <span className="min-w-9 text-right">{time(value)}</span>;
  const remaining = <span className="min-w-9">−{time(Math.max(0, duration - value))}</span>;

  const slider = (
    <Slider
      value={value}
      min={0}
      max={max}
      step={1}
      largeStep={10}
      format={(seconds: number) => `${time(seconds)} sur ${time(duration)}`}
      onValueChange={(next: number) => setDraft(next)}
      onValueCommit={(next: number) => {
        seek(next);
        setDraft(null);
      }}
      className="min-w-0 flex-1"
    >
      <SliderControl
        className="seek-control"
        onPointerMove={(event) => {
          if (event.pointerType !== "mouse") return;
          const box = event.currentTarget.getBoundingClientRect();
          setAim(Math.min(1, Math.max(0, (event.clientX - box.left) / box.width)));
        }}
        onPointerLeave={() => setAim(null)}
      >
        <SliderTrack
          className="seek-track"
          style={{ "--played": `${(value / max) * 100}%` } as React.CSSProperties}
        >
          <span aria-hidden="true" className="seek-wave" />
          <span aria-hidden="true" className="seek-rest" />
          <SliderThumb aria-label="Position dans le morceau" className="seek-thumb" />
          {aim !== null && duration > 0 && (
            <span aria-hidden="true" className="seek-aim" style={{ left: `${aim * 100}%` }}>
              {time(aim * duration)}
            </span>
          )}
        </SliderTrack>
      </SliderControl>
    </Slider>
  );

  if (stacked) {
    return (
      <div className="flex flex-col gap-1.5 text-xs leading-4 text-text-2 tabular-nums">
        {slider}
        <div className="flex justify-between">
          <span>{time(value)}</span>
          <span>−{time(Math.max(0, duration - value))}</span>
        </div>
      </div>
    );
  }
  return (
    <div className="flex w-full items-center gap-3 text-xs leading-4 text-muted tabular-nums">
      {elapsed}
      {slider}
      {remaining}
    </div>
  );
}

export function Volume() {
  const volume = usePlayer((s) => s.volume);
  const Icon = volume === 0 ? SpeakerSlashIcon : volume < 0.5 ? SpeakerLowIcon : SpeakerHighIcon;
  return (
    <div className="flex items-center gap-1">
      <button
        type="button"
        onClick={toggleMute}
        aria-label={volume === 0 ? "Remettre le son" : "Couper le son"}
        aria-keyshortcuts="M"
        className="grid size-10 place-items-center rounded-full border-0 bg-transparent text-text-2 hover:bg-hover hover:text-text"
      >
        <Icon size={20} aria-hidden="true" />
      </button>
      <Slider
        value={volume}
        min={0}
        max={1}
        step={0.05}
        format={{ style: "percent" }}
        onValueChange={(next: number) => setVolume(next)}
        className="w-24"
      >
        <SliderControl className="volume-control">
          <SliderTrack className="volume-track">
            <SliderIndicator className="volume-fill" />
            <SliderThumb aria-label="Volume" className="volume-thumb" />
          </SliderTrack>
        </SliderControl>
      </Slider>
    </div>
  );
}

/** Stops the listening and hides the bar. */
export function CloseButton() {
  return (
    <button
      type="button"
      onClick={closePlayer}
      aria-label="Fermer le lecteur"
      className="grid size-10 flex-none place-items-center rounded-full border-0 bg-transparent text-muted hover:bg-hover hover:text-text"
    >
      <XIcon size={18} aria-hidden="true" />
    </button>
  );
}

/** Lyrics (L) and "À suivre" (Q). */
export function PanelToggles({ lyrics = true }: { lyrics?: boolean }) {
  const expanded = usePlayer((s) => s.expanded);
  const queueOpen = usePlayer((s) => s.expanded && s.queueOpen);
  return (
    <>
      {lyrics && (
        <Toggle
          pressed={expanded}
          onPressedChange={toggleLyrics}
          aria-label="Paroles"
          aria-keyshortcuts="L"
          className={panel}
        >
          <QuotesIcon size={20} aria-hidden="true" />
        </Toggle>
      )}
      <Toggle
        pressed={queueOpen}
        onPressedChange={toggleQueue}
        aria-label="À suivre"
        aria-keyshortcuts="Q"
        className={panel}
      >
        <QueueIcon size={20} aria-hidden="true" />
      </Toggle>
    </>
  );
}
