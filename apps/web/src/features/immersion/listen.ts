import { createListener, toBands, type Feel } from "./analysis";

type Capturable = HTMLMediaElement & { captureStream?: () => MediaStream };

/** Reads what is heard now, and lays the spectrum into the bands given. */
type Ear = { context: AudioContext; read: (dt: number, bands: Uint8Array) => Feel };

/** One ear for the whole visit, made at the first immersion. */
let ear: Ear | null | undefined;

/**
 * Listens to the playing element through a copy of its sound (captureStream), so playback itself
 * never goes through the Web Audio graph: closing the immersion, a locked phone or a suspended
 * context cannot silence the music. Browsers without captureStream (Safari) get null, and the
 * scene breathes on its own.
 *
 * Must run during a click: browsers only let a sound context start after a gesture.
 */
export function hear(audio: HTMLAudioElement | null): Ear | null {
  if (ear !== undefined) {
    if (ear?.context.state === "suspended") void ear.context.resume();
    return ear;
  }
  const element = audio as Capturable | null;
  if (!element?.captureStream || typeof AudioContext === "undefined") return (ear = null);

  const context = new AudioContext();
  const stream = element.captureStream();
  const analyser = context.createAnalyser();
  analyser.fftSize = 2048;
  analyser.smoothingTimeConstant = 0.5;
  // Some browsers only run a graph that reaches the speakers: a silent way out.
  const mute = context.createGain();
  mute.gain.value = 0;
  analyser.connect(mute).connect(context.destination);

  // Each new track gives the stream a new audio track: follow it.
  let source: MediaStreamAudioSourceNode | null = null;
  const follow = () => {
    const track = stream.getAudioTracks().at(-1);
    if (!track) return;
    source?.disconnect();
    source = context.createMediaStreamSource(new MediaStream([track]));
    source.connect(analyser);
  };
  stream.addEventListener("addtrack", follow);
  follow();

  const step = createListener(context.sampleRate, analyser.frequencyBinCount);
  const spectrum = new Uint8Array(analyser.frequencyBinCount);
  ear = {
    context,
    read: (dt, bands) => {
      analyser.getByteFrequencyData(spectrum);
      toBands(spectrum, context.sampleRate, bands);
      return step(spectrum, dt);
    },
  };
  return ear;
}

/** Lets the sound context rest while nothing looks at it. */
export function rest() {
  if (ear?.context.state === "running") void ear.context.suspend();
}
