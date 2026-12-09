import { useEffect, useState } from "react";

const BARS = 240;

// Decoding a song takes a moment: each track is drawn once per tab.
const peaksCache = new Map<string, Promise<number[] | null>>();

async function readPeaks(trackId: string): Promise<number[] | null> {
  const response = await fetch(`/api/tracks/${encodeURIComponent(trackId)}/audio`).catch(
    () => null,
  );
  if (!response?.ok) return null;
  try {
    // An offline context decodes without asking to play anything.
    const audio = await new OfflineAudioContext(1, 1, 44_100).decodeAudioData(
      await response.arrayBuffer(),
    );
    const samples = audio.getChannelData(0);
    const step = Math.max(1, Math.floor(samples.length / BARS));
    const peaks: number[] = [];
    for (let bar = 0; bar < BARS; bar++) {
      let peak = 0;
      const end = Math.min(samples.length, (bar + 1) * step);
      // Every 16th sample is enough to see the loud and the quiet parts.
      for (let i = bar * step; i < end; i += 16) peak = Math.max(peak, Math.abs(samples[i] ?? 0));
      peaks.push(peak);
    }
    const loudest = Math.max(...peaks, 0.01);
    return peaks.map((peak) => peak / loudest);
  } catch {
    return null;
  }
}

function usePeaks(trackId: string): number[] | null | undefined {
  const [peaks, setPeaks] = useState<{ trackId: string; peaks: number[] | null } | null>(null);
  useEffect(() => {
    let live = true;
    let pending = peaksCache.get(trackId);
    if (!pending) {
      pending = readPeaks(trackId);
      peaksCache.set(trackId, pending);
    }
    void pending.then((result) => {
      if (live) setPeaks({ trackId, peaks: result });
    });
    return () => {
      live = false;
    };
  }, [trackId]);
  return peaks?.trackId === trackId ? peaks.peaks : undefined;
}

/**
 * The track's sound, with a mark where each line starts and the playhead. A pointer convenience:
 * the list of lines below does the same with the keyboard.
 */
export function Waveform({
  trackId,
  durationMs,
  marks,
  positionMs,
  onSeek,
}: {
  trackId: string;
  durationMs: number;
  marks: { key: string; timeMs: number; doubt: boolean }[];
  positionMs: number;
  onSeek: (ms: number) => void;
}) {
  const peaks = usePeaks(trackId);
  const at = (ms: number) => `${Math.min(100, Math.max(0, (ms / durationMs) * 100))}%`;
  return (
    <div aria-hidden="true" className="rounded-xl border border-line bg-surface px-3 py-2">
      <div
        onClick={(event) => {
          const box = event.currentTarget.getBoundingClientRect();
          onSeek(((event.clientX - box.left) / box.width) * durationMs);
        }}
        className="relative h-16 cursor-pointer select-none"
      >
        {peaks ? (
          <svg
            viewBox={`0 0 ${BARS} 100`}
            preserveAspectRatio="none"
            className="absolute inset-0 size-full"
          >
            {peaks.map((peak, bar) => (
              <rect
                key={`bar-${bar}`}
                x={bar + 0.2}
                width={0.6}
                y={50 - Math.max(1, peak * 48)}
                height={Math.max(2, peak * 96)}
                className={(bar / BARS) * durationMs < positionMs ? "fill-text-2" : "fill-muted"}
              />
            ))}
          </svg>
        ) : (
          <div className="absolute inset-x-0 top-1/2 h-px bg-line" />
        )}
        {marks.map((mark) => (
          <span
            key={mark.key}
            style={{ left: at(mark.timeMs) }}
            className={`absolute inset-y-0 w-px ${mark.doubt ? "bg-accent" : "bg-text/50"}`}
          />
        ))}
        {positionMs >= 0 ? (
          <span style={{ left: at(positionMs) }} className="absolute -inset-y-1 w-0.5 bg-text" />
        ) : null}
      </div>
    </div>
  );
}
