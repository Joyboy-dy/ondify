/** What the scene follows, each from 0 to 1. */
export type Feel = {
  /** Low, mid and high frequencies right now. */
  bass: number;
  mid: number;
  high: number;
  /** Jumps to 1 on a beat, then fades. */
  beat: number;
  /** The mood over the last seconds: how loud and busy, how bright. */
  energy: number;
  bright: number;
};

const STILL: Feel = { bass: 0, mid: 0, high: 0, beat: 0, energy: 0, bright: 0.5 };

const clamp = (value: number) => Math.min(1, Math.max(0, value));

/** Moves toward a target, quickly on the way up and slowly on the way down (time constants in s). */
export const follow = (value: number, target: number, dt: number, rise: number, fall: number) =>
  value + (target - value) * (1 - Math.exp(-dt / (target > value ? rise : fall)));

/** The shortest gap between two beats: about 240 beats per minute. */
const BEAT_GAP = 0.25;

/**
 * Reads a spectrum (the analyser's bytes, from 0 Hz to half the sample rate) frame after frame.
 * A beat is a jump of the bass well above its recent jumps; the mood follows the level and the
 * spectrum's centre of gravity over several seconds, so it changes with the song, not the bar.
 */
export function createListener(sampleRate: number, bins: number) {
  const at = (hz: number) => Math.min(bins - 1, Math.round((hz / (sampleRate / 2)) * bins));
  const band = (spectrum: Uint8Array, low: number, high: number) => {
    let sum = 0;
    const from = at(low);
    const to = Math.max(from + 1, at(high));
    for (let i = from; i < to; i++) sum += spectrum[i] ?? 0;
    return sum / ((to - from) * 255);
  };

  const feel = { ...STILL };
  let lastBass = 0;
  let jumps = 0.02;
  let sinceBeat = BEAT_GAP;

  return function step(spectrum: Uint8Array, dt: number): Feel {
    const bass = band(spectrum, 30, 160);
    const mid = band(spectrum, 160, 2000);
    const high = band(spectrum, 2000, 11000);

    const jump = Math.max(0, bass - lastBass);
    lastBass = bass;
    sinceBeat += dt;
    if (jump > jumps * 2.2 + 0.015 && bass > 0.2 && sinceBeat >= BEAT_GAP) {
      sinceBeat = 0;
      feel.beat = 1;
    } else {
      feel.beat *= Math.exp(-dt / 0.2);
    }
    jumps = follow(jumps, jump, dt, 0.4, 0.4);

    let weight = 0;
    let centre = 0;
    for (let i = 1; i < bins; i++) {
      const level = spectrum[i] ?? 0;
      weight += level;
      centre += level * i;
    }
    const hz = weight > 0 ? ((centre / weight) * sampleRate) / 2 / bins : 0;
    const level = (bass + mid + high) / 3;

    feel.bass = follow(feel.bass, clamp((bass - 0.25) / 0.6), dt, 0.05, 0.25);
    feel.mid = follow(feel.mid, clamp((mid - 0.15) / 0.55), dt, 0.08, 0.3);
    feel.high = follow(feel.high, clamp((high - 0.05) / 0.45), dt, 0.05, 0.3);
    feel.energy = follow(feel.energy, clamp((level - 0.12) / 0.4), dt, 3, 5);
    if (weight > 0) feel.bright = follow(feel.bright, clamp(Math.log2(hz / 400) / 3.3), dt, 3, 3);
    return { ...feel };
  };
}

/**
 * Without a way to hear the music (some browsers keep it to themselves), a slow breath: the
 * scene still moves while it plays and settles once it stops.
 */
export function createBreath() {
  const feel = { ...STILL };
  let time = 0;
  return function step(playing: boolean, dt: number): Feel {
    time += dt;
    const on = playing ? 1 : 0;
    const swell = 0.5 + 0.5 * Math.sin(time * 1.3);
    feel.bass = follow(feel.bass, on * 0.35 * swell, dt, 0.4, 0.6);
    feel.mid = follow(feel.mid, on * 0.3, dt, 1, 1);
    feel.high = follow(feel.high, on * 0.25 * (0.5 + 0.5 * Math.sin(time * 0.7)), dt, 1, 1);
    feel.energy = follow(feel.energy, on * 0.4, dt, 3, 5);
    return { ...feel };
  };
}
