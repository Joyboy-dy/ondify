import { HeartIcon } from "@phosphor-icons/react/ssr";

/** The square of "Titres likés": a heart on the accent, as music apps mark it. Decorative. */
export function LikedCover({ className, size }: { className: string; size: number }) {
  return (
    <span
      aria-hidden="true"
      className={`grid place-items-center bg-accent text-on-accent ${className}`}
    >
      <HeartIcon weight="fill" size={size} />
    </span>
  );
}
