import { useEffect, useRef, useState } from "react";
import { EarIcon, MinusIcon, PlusIcon } from "@phosphor-icons/react/ssr";
import { Field, FieldDescription, FieldLabel } from "@ui-sdk/react/field";
import { Textarea } from "@ui-sdk/react/textarea";
import {
  MAX_LYRICS_LENGTH,
  formatStamp,
  parseLyrics,
  writeLyrics,
  type LyricLine,
  type LyricsSave,
  type LyricsView,
  type TrackLyricsPage,
} from "@ondify/shared";
import { FormAlert } from "@/components/form-alert";
import { quietButton } from "@/components/quiet-button";
import { SheetHeader, type SheetList } from "@/features/admin/sheet-header";
import { Waveform } from "@/features/admin/waveform";
import { forgetLyrics } from "@/features/player/lyrics-panel";
import { currentTime, currentTrack, playTrackAt, usePlayer } from "@/features/player/player-store";
import { callApi } from "@/lib/api";
import { useSubmit } from "@/lib/use-submit";

const POLL_MS = 4000;
const NUDGE_MS = 100;

const sameNumbers = (a: number[], b: number[]) =>
  a.length === b.length && a.every((value, index) => value === b[index]);

const lineWord = (count: number) => (count > 1 ? "lignes" : "ligne");

function summary(title: string, lines: LyricLine[]): string {
  if (lines.length === 0) return `${title} · pas encore de paroles`;
  const placed = lines.filter((line) => line.timeMs !== null).length;
  const state =
    placed === 0
      ? "pas encore calées"
      : placed === lines.length
        ? "toutes calées"
        : `${placed} sur ${lines.length} calées`;
  return `${title} · ${lines.length} ${lineWord(lines.length)}, ${state}`;
}

const smallButton =
  "inline-flex h-8 items-center justify-center rounded-md border-0 bg-transparent px-2 text-sm leading-5 text-text-2 hover:bg-hover hover:text-text aria-disabled:text-muted aria-disabled:hover:bg-transparent";

/**
 * The lyrics of one track: pasted as text, then placed on the music by ear (a key at the start of
 * each line), by the align service, or line by line.
 */
export function LyricsEditor({
  track,
  lyrics,
  back,
}: TrackLyricsPage & {
  back: SheetList;
}) {
  const [saved, setSaved] = useState(lyrics);
  const [lines, setLines] = useState(lyrics.lines);
  const [doubts, setDoubts] = useState(lyrics.doubts);
  // The text being written, or null while the lines are placed.
  const [draft, setDraft] = useState<string | null>(lyrics.lines.length > 0 ? null : "");
  // The next line to place by ear, or null outside that mode.
  const [tapAt, setTapAt] = useState<number | null>(null);
  const [asking, setAsking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const tapButton = useRef<HTMLButtonElement>(null);

  const source = {
    label: "les paroles du morceau",
    href: `/admin/bibliotheque/${track.id}/paroles`,
  };
  const isCurrent = usePlayer((s) => currentTrack(s)?.id === track.id);
  const positionMs = usePlayer((s) =>
    currentTrack(s)?.id === track.id ? Math.round(s.position * 1000) : -1,
  );

  const editing = draft !== null;
  const shown = editing ? parseLyrics(draft) : lines;
  const text = writeLyrics(shown);
  const textChanged = text !== writeLyrics(saved.lines);
  const dirty = textChanged || (!editing && !sameNumbers(doubts, saved.doubts));
  const dirtyRef = useRef(dirty);
  useEffect(() => {
    dirtyRef.current = dirty;
  });

  const take = (view: LyricsView) => {
    setSaved(view);
    setLines(view.lines);
    setDoubts(view.doubts);
  };

  const persist = async (): Promise<string | null> => {
    const body: LyricsSave = { text, doubts: editing && textChanged ? [] : doubts };
    const result = await callApi<LyricsView>(`/admin/tracks/${track.id}/lyrics`, body, "PUT");
    if (!result.ok) return result.message;
    take(result.data);
    setDraft(result.data.lines.length > 0 ? null : "");
    forgetLyrics(track.id);
    return null;
  };

  const save = useSubmit(async () => {
    setNotice(null);
    const message = await persist();
    if (!message) setNotice("Paroles enregistrées.");
    return message;
  });

  const askAlign = async () => {
    if (asking || saved.align === "PENDING") return;
    setAsking(true);
    setError(null);
    setNotice(null);
    setTapAt(null);
    let message = dirty ? await persist() : null;
    if (!message) {
      const result = await callApi<LyricsView>(`/admin/tracks/${track.id}/lyrics/align`, {});
      if (result.ok) setSaved(result.data);
      else message = result.message;
    }
    setError(message);
    setAsking(false);
  };

  // While the align service works, the page asks for news. Unsaved changes are never replaced.
  useEffect(() => {
    if (saved.align !== "PENDING") return;
    const timer = setInterval(() => {
      void callApi<TrackLyricsPage>(`/admin/tracks/${track.id}/lyrics`).then((result) => {
        if (!result.ok || result.data.lyrics.align === "PENDING") return;
        const view = result.data.lyrics;
        if (dirtyRef.current) {
          setSaved((current) => ({ ...current, align: view.align }));
        } else {
          setSaved(view);
          setLines(view.lines);
          setDoubts(view.doubts);
        }
        forgetLyrics(track.id);
      });
    }, POLL_MS);
    return () => clearInterval(timer);
  }, [saved.align, track.id]);

  const tapping = tapAt !== null;
  useEffect(() => {
    if (tapping) tapButton.current?.focus();
  }, [tapping]);

  const place = (index: number, timeMs: number | null) => {
    setNotice(null);
    setLines((list) =>
      list.map((line, i) =>
        i === index
          ? { ...line, timeMs: timeMs === null ? null : Math.max(0, Math.round(timeMs)) }
          : line,
      ),
    );
    setDoubts((list) => list.filter((i) => i !== index));
  };

  // Placing by ear starts at the first line without a time, a moment before the line above it.
  const startTap = () => {
    const unplaced = lines.findIndex((line) => line.timeMs === null);
    const from = Math.max(0, unplaced);
    const before = from > 0 ? (lines[from - 1]?.timeMs ?? 0) : 0;
    setTapAt(from);
    playTrackAt(track, source, Math.max(0, before / 1000 - 2));
  };

  const tap = () => {
    if (tapAt === null) return;
    place(tapAt, currentTime() * 1000);
    setTapAt(tapAt + 1 < lines.length ? tapAt + 1 : null);
  };

  let current = -1;
  if (!editing && positionMs >= 0) {
    lines.forEach((line, index) => {
      if (line.timeMs !== null && line.timeMs <= positionMs) current = index;
    });
  }

  const status =
    saved.align === "PENDING"
      ? "Calage automatique en cours : une à deux minutes. La page se met à jour toute seule."
      : saved.align === "FAILED"
        ? "Le calage automatique n'a pas abouti. Cale les lignes en écoutant le morceau."
        : !editing && doubts.length > 0
          ? `${doubts.length} ${lineWord(doubts.length)} à vérifier : écoute-les et corrige leur temps si besoin.`
          : notice;

  return (
    <>
      <SheetHeader list={back} form="lyrics" pending={save.pending} canSave={dirty} />

      <div className="flex flex-col gap-1">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Paroles</h1>
        <p className="m-0 text-sm leading-5 text-muted [overflow-wrap:anywhere]">
          {summary(track.title, shown)}
        </p>
      </div>

      <FormAlert message={save.error ?? error} />
      <p role="status" className={status ? "m-0 text-sm leading-5 text-text-2" : "sr-only"}>
        {status}
      </p>

      <form
        id="lyrics"
        method="post"
        onSubmit={(event) => {
          if (dirty) void save.onSubmit(event);
          else event.preventDefault();
        }}
        className="flex flex-col gap-5"
      >
        {editing ? (
          <>
            <Field name="text">
              <FieldLabel>Texte des paroles</FieldLabel>
              <Textarea
                value={draft}
                onChange={(event) => setDraft(event.currentTarget.value)}
                rows={16}
                maxLength={MAX_LYRICS_LENGTH}
                placeholder="Colle les paroles ici, un vers par ligne."
              />
              <FieldDescription>
                Les repères comme [Refrain] sont ignorés. Des paroles LRC gardent leurs temps.
              </FieldDescription>
            </Field>
            {shown.length > 0 ? (
              <button
                type="button"
                className={`${quietButton} self-start`}
                onClick={() => {
                  if (textChanged) setDoubts([]);
                  setLines(shown);
                  setDraft(null);
                }}
              >
                Caler les lignes
              </button>
            ) : null}
          </>
        ) : (
          <>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={startTap}
                aria-disabled={tapping || undefined}
                className="inline-flex h-10 items-center gap-2 rounded-[10px] border-0 bg-text px-4 text-sm font-medium text-bg hover:brightness-95 aria-disabled:opacity-45"
              >
                <EarIcon size={18} aria-hidden="true" />
                Caler en écoutant
              </button>
              <button
                type="button"
                onClick={() => void askAlign()}
                aria-disabled={asking || saved.align === "PENDING" || undefined}
                className={quietButton}
              >
                {asking ? "Demande en cours…" : "Caler automatiquement"}
              </button>
              <button
                type="button"
                onClick={() => {
                  setTapAt(null);
                  setDraft(writeLyrics(lines));
                }}
                className={quietButton}
              >
                Modifier le texte
              </button>
            </div>

            {tapAt !== null ? (
              <div className="glass flex flex-col gap-3 rounded-2xl p-4 md:flex-row md:items-center">
                <div className="min-w-0 flex-1">
                  <p className="m-0 text-sm leading-5 text-text-2">
                    Ligne {tapAt + 1} sur {lines.length} : appuie au premier mot.
                  </p>
                  <p className="m-0 text-lg leading-7 font-medium [overflow-wrap:anywhere]">
                    {lines[tapAt]?.text}
                  </p>
                </div>
                <button
                  ref={tapButton}
                  type="button"
                  aria-keyshortcuts="Space Enter"
                  // Pressed, not released: the time is taken when the key or the finger goes down.
                  onPointerDown={tap}
                  onKeyDown={(event) => {
                    if (event.key !== " " && event.key !== "Enter") return;
                    event.preventDefault();
                    if (!event.repeat) tap();
                  }}
                  // Assistive technologies click without a pointer or a key (detail 0).
                  onClick={(event) => {
                    if (event.detail === 0) tap();
                  }}
                  className="h-12 rounded-xl border-0 bg-accent px-6 text-base font-medium text-on-accent hover:brightness-105"
                >
                  Ligne suivante
                </button>
                <button type="button" onClick={() => setTapAt(null)} className={quietButton}>
                  Arrêter
                </button>
              </div>
            ) : null}

            {track.durationMs > 0 ? (
              <Waveform
                trackId={track.id}
                durationMs={track.durationMs}
                positionMs={positionMs}
                marks={lines.flatMap((line, index) =>
                  line.timeMs === null
                    ? []
                    : [{ key: `${index}`, timeMs: line.timeMs, doubt: doubts.includes(index) }],
                )}
                onSeek={(ms) => playTrackAt(track, source, ms / 1000)}
              />
            ) : null}

            <ol className="m-0 flex list-none flex-col p-0">
              {lines.map((line, index) => (
                <LineRow
                  key={`${index}:${line.text}`}
                  index={index}
                  line={line}
                  doubt={doubts.includes(index)}
                  current={index === current}
                  canPlaceHere={isCurrent}
                  onListen={(ms) => playTrackAt(track, source, ms / 1000)}
                  onPlace={(ms) => place(index, ms)}
                  onChecked={() => setDoubts((list) => list.filter((i) => i !== index))}
                />
              ))}
            </ol>
          </>
        )}
      </form>
    </>
  );
}

function LineRow({
  index,
  line,
  doubt,
  current,
  canPlaceHere,
  onListen,
  onPlace,
  onChecked,
}: {
  index: number;
  line: LyricLine;
  doubt: boolean;
  current: boolean;
  canPlaceHere: boolean;
  onListen: (ms: number) => void;
  onPlace: (ms: number | null) => void;
  onChecked: () => void;
}) {
  const time = line.timeMs;
  const number = index + 1;
  return (
    <li
      aria-current={current ? "true" : undefined}
      className="grid grid-cols-[84px_minmax(0,1fr)] items-start gap-x-3 rounded-lg px-1 py-1.5 aria-[current=true]:bg-hover md:grid-cols-[84px_minmax(0,1fr)_auto] md:items-center"
    >
      <button
        type="button"
        onClick={() => time !== null && onListen(time)}
        aria-disabled={time === null || undefined}
        aria-label={
          time === null
            ? `Ligne ${number}, pas encore calée`
            : `Écouter depuis la ligne ${number}, à ${formatStamp(time)}`
        }
        className={`${smallButton} justify-start tabular-nums`}
      >
        {time === null ? "–" : formatStamp(time)}
      </button>
      <div className="flex min-w-0 flex-col py-1">
        <span className="text-base leading-6 [overflow-wrap:anywhere]">{line.text}</span>
        {doubt ? (
          <span className="text-xs leading-4 text-accent-text">
            À vérifier ·{" "}
            <button
              type="button"
              onClick={onChecked}
              className="border-0 bg-transparent p-0 text-xs leading-4 text-accent-text underline underline-offset-2 hover:text-text"
            >
              C'est juste
            </button>
          </span>
        ) : null}
      </div>
      <div className="col-start-2 flex flex-wrap gap-1 md:col-start-auto">
        <button
          type="button"
          onClick={() => canPlaceHere && onPlace(currentTime() * 1000)}
          aria-disabled={!canPlaceHere || undefined}
          aria-label={`Caler la ligne ${number} ici`}
          className={smallButton}
        >
          Caler ici
        </button>
        <button
          type="button"
          onClick={() => time !== null && onPlace(time - NUDGE_MS)}
          aria-disabled={time === null || undefined}
          aria-label={`Avancer la ligne ${number} de 0,1 seconde`}
          className={smallButton}
        >
          <MinusIcon size={16} aria-hidden="true" />
        </button>
        <button
          type="button"
          onClick={() => time !== null && onPlace(time + NUDGE_MS)}
          aria-disabled={time === null || undefined}
          aria-label={`Retarder la ligne ${number} de 0,1 seconde`}
          className={smallButton}
        >
          <PlusIcon size={16} aria-hidden="true" />
        </button>
      </div>
    </li>
  );
}
