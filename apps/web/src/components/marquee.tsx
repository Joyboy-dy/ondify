import { useEffect, useRef, useState } from "react";

/** Pixels a second: slow enough to read while it moves. */
const SPEED = 32;

/**
 * One line for a title or a name, never wrapped. Too long for its place, it ends with "…" and
 * scrolls in a loop, resting at its start on each pass: always where the playing track shows
 * (`auto`), elsewhere only while its row (the link or button around it) is hovered or reached
 * with the keyboard. Nothing moves when the system asks for less motion: the whole text then
 * shows in the browser's tooltip.
 */
export function Marquee({
  text,
  auto = false,
  className = "",
}: {
  text: string;
  auto?: boolean;
  className?: string;
}) {
  const box = useRef<HTMLSpanElement>(null);
  const [long, setLong] = useState(false);
  const [near, setNear] = useState(false);
  const [still] = useState(
    () =>
      typeof matchMedia === "function" && matchMedia("(prefers-reduced-motion: reduce)").matches,
  );
  const moving = long && (auto || near) && !still;

  // Too long or not: compared with the room the line has, again when it or the font changes.
  useEffect(() => {
    const el = box.current;
    const first = el?.querySelector<HTMLElement>("[data-marquee-text]");
    if (!el || !first) return;
    const measure = () => {
      const style = getComputedStyle(el);
      const room = el.clientWidth - parseFloat(style.paddingLeft) - parseFloat(style.paddingRight);
      setLong(first.scrollWidth > room + 1);
    };
    const observer = new ResizeObserver(measure);
    observer.observe(el);
    void document.fonts.ready.then(measure);
    return () => observer.disconnect();
  }, [text]);

  // In a list, the row says when: under the mouse, or focused from the keyboard (not by a click).
  // A finger has no hover: a tap only plays the row, the text stays as it is.
  useEffect(() => {
    const host = box.current?.closest<HTMLElement>("a, button, [data-marquee-host]");
    if (auto || !host) return;
    const enter = (event: PointerEvent) => setNear(event.pointerType !== "touch");
    const leave = () => setNear(false);
    const focus = () => setNear(host.matches(":focus-visible"));
    host.addEventListener("pointerenter", enter);
    host.addEventListener("pointerleave", leave);
    host.addEventListener("focusin", focus);
    host.addEventListener("focusout", leave);
    return () => {
      host.removeEventListener("pointerenter", enter);
      host.removeEventListener("pointerleave", leave);
      host.removeEventListener("focusin", focus);
      host.removeEventListener("focusout", leave);
    };
  }, [auto]);

  // Each pass rests at the start, then slides by one text and its gap: the copy takes its place.
  useEffect(() => {
    const track = box.current?.firstElementChild;
    const first = track?.firstElementChild;
    if (!moving || !(track instanceof HTMLElement) || !(first instanceof HTMLElement)) return;
    const rest = auto ? 2000 : 600;
    const distance = first.offsetWidth + parseFloat(getComputedStyle(track).columnGap);
    const duration = rest + (distance / SPEED) * 1000;
    const animation = track.animate(
      [
        { transform: "translateX(0)" },
        { transform: "translateX(0)", offset: rest / duration },
        { transform: `translateX(${-distance}px)` },
      ],
      { duration, iterations: Infinity },
    );
    return () => animation.cancel();
  }, [moving, auto, text]);

  return (
    <span
      ref={box}
      data-marquee={moving ? "moving" : undefined}
      title={long && still ? text : undefined}
      className={`marquee ${className}`}
    >
      <span className="marquee-track">
        <span data-marquee-text className="marquee-text">
          {text}
        </span>
        {moving && (
          <span aria-hidden="true" className="marquee-text">
            {text}
          </span>
        )}
      </span>
    </span>
  );
}
