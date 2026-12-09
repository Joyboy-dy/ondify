/** The floating list of a menu: glass, scrolls past its room with faded edges. */
export const menuContent =
  "glass fade-y z-50 flex max-h-[min(420px,var(--available-height))] max-w-[min(320px,calc(100vw-24px))] min-w-56 flex-col overflow-y-auto rounded-xl p-1.5 shadow-[0_16px_48px_rgb(0_0_0/0.35)]";

/** One line per item, never wrapped: a long name inside goes in a `truncate` span. */
export const menuItem =
  "flex h-10 flex-none items-center gap-3 rounded-lg px-3 text-sm leading-5 whitespace-nowrap text-text no-underline outline-none data-disabled:opacity-45 data-highlighted:bg-hover";

/** The item that destroys something. */
export const menuDanger = `${menuItem} text-danger`;
