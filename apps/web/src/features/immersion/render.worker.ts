import { createPainter, type Message, type Painter, type Start } from "./painter";

type Received = { type: "start"; canvas: OffscreenCanvas; start: Start } | Message;

// The scene drawn away from the page: a busy page cannot make it stutter, nor it the page.
let painter: Painter | null = null;

self.onmessage = (event: MessageEvent<Received>) => {
  const message = event.data;
  if (message.type !== "start") painter?.receive(message);
  else {
    painter = createPainter(message.canvas, message.start, () => self.postMessage("failed"));
    if (!painter) self.postMessage("failed");
  }
};
