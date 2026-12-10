import type { Feel } from "./analysis";
import { createDirector } from "./choose";
import type { Look, Message, Painter, Start } from "./painter";

export type Stage = {
  /** A song's look: new colours now, and its own scene once it has been heard a little. */
  song: (look: Look) => void;
  /** Another scene, at the listener's request. */
  skip: () => void;
  stop: () => void;
};

/**
 * The director outlives the immersion. Reopened on the same song, it shows the scene that was on
 * screen (the listener's choice included); on another song, that scene stays a few seconds, then
 * the song's own comes, as when the song changes inside. The first opening draws one at random.
 */
let kept: ReturnType<typeof createDirector> | null = null;

function place(host: HTMLElement) {
  const canvas = document.createElement("canvas");
  canvas.className = "absolute inset-0 size-full";
  host.append(canvas);
  return canvas;
}

/**
 * Sets the scene up in `host`: listens on the page (`listen` reads what is heard), chooses the
 * scenes, and has them drawn off the page's thread when the browser can hand a canvas to a
 * worker, on it otherwise. Each start takes a fresh canvas: one given to a
 * worker can never be drawn on again. `failed` runs when nothing can draw.
 */
export function startStage(
  host: HTMLElement,
  { calm, look, listen }: { calm: boolean; look: Look; listen: (dt: number) => Feel },
  failed: () => void,
): Stage {
  const director = (kept ??= createDirector(look.seed, Math.random()));
  director.song(look.seed);
  let start: Start = { calm, look, scene: director.scene };
  let size: Message | null = null;
  let canvas = place(host);
  let worker: Worker | null = null;
  let painter: Painter | null = null;
  let stopped = false;
  let frame = 0;

  const send = (message: Message) => {
    if (message.type === "look") start = { ...start, look: message.look };
    if (message.type === "scene") start = { ...start, scene: message.scene };
    if (message.type === "size") size = message;
    if (worker) worker.postMessage(message);
    else painter?.receive(message);
  };

  const observer = new ResizeObserver(() =>
    send({
      type: "size",
      width: host.clientWidth,
      height: host.clientHeight,
      ratio: devicePixelRatio,
    }),
  );
  /** Stops listening, choosing and drawing. */
  const halt = () => {
    stopped = true;
    cancelAnimationFrame(frame);
    observer.disconnect();
    worker?.terminate();
    painter?.stop();
    canvas.remove();
  };

  const onPage = async () => {
    worker?.terminate();
    worker = null;
    canvas.remove();
    canvas = place(host);
    const { createPainter } = await import("./painter");
    if (stopped) return;
    painter = createPainter(canvas, start, () => {
      halt();
      failed();
    });
    if (!painter) {
      halt();
      failed();
    } else if (size) painter.receive(size);
  };

  if ("transferControlToOffscreen" in canvas && typeof Worker !== "undefined") {
    worker = new Worker(new URL("./render.worker.ts", import.meta.url), { type: "module" });
    worker.onmessage = (event) => {
      if (event.data === "failed" && worker) void onPage();
    };
    worker.onerror = () => void onPage();
    const offscreen = canvas.transferControlToOffscreen();
    worker.postMessage({ type: "start", canvas: offscreen, start }, [offscreen]);
  } else void onPage();

  observer.observe(host);

  let last = performance.now();
  const tick = (now: number) => {
    frame = requestAnimationFrame(tick);
    const dt = Math.min(0.1, (now - last) / 1000);
    last = now;
    const feel = listen(dt);
    send({ type: "feel", feel });
    const scene = director.step(dt, feel.energy);
    if (scene) send({ type: "scene", scene });
  };
  frame = requestAnimationFrame(tick);

  return {
    song: (next) => {
      director.song(next.seed);
      send({ type: "look", look: next });
    },
    skip: () => send({ type: "scene", scene: director.skip() }),
    stop: halt,
  };
}
