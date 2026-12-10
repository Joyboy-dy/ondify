import type { RefObject } from "react";
import { useShortcut } from "@ui-sdk/react/shortcuts";
import {
  changeVolume,
  seekBy,
  toggleLyrics,
  toggleMute,
  togglePlay,
  toggleQueue,
  usePlayer,
} from "./player-store";

/** The button the keyboard reached: Space must press it. One just clicked keeps the focus without
 *  the ring, and then Space means play or pause, as in music apps. */
const PRESSABLE =
  "button, [role=button], [role=checkbox], [role=switch], [role=radio], [role=tab], [role=menuitem], [role=option], summary";
const keyboardButton = () =>
  !!document.activeElement?.closest(PRESSABLE)?.matches(":focus-visible");

/** Play or pause from the keyboard. A button left focused by a click lets go of the focus first,
 *  to its dialog when there is one, so its own Space press does not follow. */
function spaceToPlay() {
  const focused = document.activeElement;
  if (focused instanceof HTMLElement && focused.closest(PRESSABLE)) {
    const dialog = focused.closest<HTMLElement>("[role=dialog]");
    if (dialog) dialog.focus({ preventScroll: true });
    else focused.blur();
  }
  togglePlay();
}

/** Space, ← → ↑ ↓, L, Q and M. Inside the full-screen player they belong to its layer; a layer
 *  without the lyrics and "À suivre" panels leaves L and Q out. */
export function PlayerShortcuts({
  layer,
  panels = true,
}: {
  layer?: RefObject<HTMLElement | null>;
  panels?: boolean;
}) {
  const ready = usePlayer((s) => s.queue !== null);
  const keys = (key: string) => (ready ? key : null);
  useShortcut(keys("space"), spaceToPlay, {
    description: "Lecture ou pause",
    layer,
    when: () => !keyboardButton(),
  });
  useShortcut(keys("arrowleft"), () => seekBy(-5), {
    description: "Reculer de 5 secondes",
    repeat: true,
    layer,
  });
  useShortcut(keys("arrowright"), () => seekBy(5), {
    description: "Avancer de 5 secondes",
    repeat: true,
    layer,
  });
  useShortcut(keys("arrowup"), () => changeVolume(0.05), {
    description: "Monter le son",
    repeat: true,
    layer,
  });
  useShortcut(keys("arrowdown"), () => changeVolume(-0.05), {
    description: "Baisser le son",
    repeat: true,
    layer,
  });
  useShortcut(panels ? keys("l") : null, toggleLyrics, { description: "Paroles", layer });
  useShortcut(panels ? keys("q") : null, toggleQueue, { description: "À suivre", layer });
  useShortcut(keys("m"), toggleMute, { description: "Couper ou remettre le son", layer });
  return null;
}
