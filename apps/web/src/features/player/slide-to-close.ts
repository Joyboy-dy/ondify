import { closePlayer } from "./player-store";

/** Past this share of its height, or this fast (px per ms), a slide closes the bar. */
const FAR = 0.75;
const FAST = 0.6;
/** Before this many pixels, a touch is still a tap. */
const TAP = 8;
const SETTLE_MS = 200;

/**
 * Ref for the player bar: a finger slides it down. It follows, fading, then leaves the screen and
 * closes the player when slid far or flicked; otherwise it slides back. A mouse never starts it,
 * sliders keep their own drag, and the click that ends a slide is swallowed, so a slide that starts
 * on the cover does not open the full player.
 */
export function slideToClose(bar: HTMLElement | null) {
  if (!bar) return;
  const still = matchMedia("(prefers-reduced-motion: reduce)").matches;
  let start: { id: number; x: number; y: number; time: number } | null = null;
  let sliding = false;
  let dy = 0;

  const place = (y: number, ms = 0) => {
    bar.style.transition =
      ms && !still ? `transform ${ms}ms ease-out, opacity ${ms}ms ease-out` : "";
    bar.style.transform = y ? `translateY(${y}px)` : "";
    bar.style.opacity = y ? String(Math.max(0, 1 - y / (bar.offsetHeight * 2))) : "";
  };
  const swallowClick = () => {
    const swallow = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
    };
    bar.addEventListener("click", swallow, { capture: true, once: true });
    setTimeout(() => bar.removeEventListener("click", swallow, { capture: true }), 400);
  };

  const down = (event: PointerEvent) => {
    if (event.pointerType === "mouse" || !event.isPrimary) return;
    if (event.target instanceof Element && event.target.closest("[role=slider], input")) return;
    start = { id: event.pointerId, x: event.clientX, y: event.clientY, time: event.timeStamp };
    sliding = false;
    dy = 0;
  };
  const move = (event: PointerEvent) => {
    if (!start || event.pointerId !== start.id) return;
    const dx = event.clientX - start.x;
    dy = event.clientY - start.y;
    if (!sliding) {
      if (Math.hypot(dx, dy) < TAP) return;
      // Sideways or up is not a slide: the touch is left alone.
      if (dy <= Math.abs(dx)) {
        start = null;
        return;
      }
      sliding = true;
      bar.setPointerCapture(event.pointerId);
    }
    place(Math.max(0, dy));
  };
  const up = (event: PointerEvent) => {
    if (!start || event.pointerId !== start.id) return;
    const speed = dy / Math.max(1, event.timeStamp - start.time);
    start = null;
    if (!sliding) return;
    sliding = false;
    swallowClick();
    if (dy > bar.offsetHeight * FAR || (speed > FAST && dy > TAP * 2)) {
      place(dy + window.innerHeight - bar.getBoundingClientRect().top, SETTLE_MS);
      setTimeout(closePlayer, still ? 0 : SETTLE_MS);
    } else {
      place(0, SETTLE_MS);
    }
  };
  const cancel = () => {
    if (sliding) place(0, SETTLE_MS);
    start = null;
    sliding = false;
  };

  bar.addEventListener("pointerdown", down);
  bar.addEventListener("pointermove", move);
  bar.addEventListener("pointerup", up);
  bar.addEventListener("pointercancel", cancel);
  return () => {
    bar.removeEventListener("pointerdown", down);
    bar.removeEventListener("pointermove", move);
    bar.removeEventListener("pointerup", up);
    bar.removeEventListener("pointercancel", cancel);
  };
}
