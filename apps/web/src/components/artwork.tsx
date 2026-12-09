import { useMemo, useState } from "react";
import { MusicNotesSimpleIcon, UserIcon } from "@phosphor-icons/react/ssr";
import type { ImageView } from "@ondify/shared";
import { coverArt } from "@/lib/generated-art";

/**
 * A cover or an artist photo. Without one, waves drawn from `seed` (the track or artist id), so
 * each stays recognisable; without a seed, a quiet icon. Decorative: the title or the name next
 * to it says what it is.
 */
export function Artwork({
  image,
  kind,
  seed,
  className,
}: {
  image: ImageView | null;
  kind: "cover" | "photo";
  seed?: string;
  className: string;
}) {
  const shape = kind === "photo" ? "rounded-full" : "rounded-xl";
  // A picture that does not load (another platform's server is down) gives way to its copies on
  // other servers, then to the drawing.
  const [failed, setFailed] = useState<string[]>([]);
  const shown = image
    ? ([image.url, ...(image.mirrors ?? [])].find((url) => !failed.includes(url)) ?? null)
    : null;
  const fail = (url: string) => setFailed((list) => (list.includes(url) ? list : [...list, url]));
  const drawn = useMemo(() => (!shown && seed ? coverArt(seed) : null), [shown, seed]);
  const src = shown ?? drawn;
  if (src) {
    return (
      <img
        src={src}
        alt=""
        loading="lazy"
        decoding="async"
        onError={shown ? () => fail(shown) : undefined}
        // A picture that failed before the page came alive never sends its error event.
        ref={(node) => {
          if (shown && node?.complete && node.naturalWidth === 0) fail(shown);
        }}
        className={`artwork ${className} ${shape} bg-hover object-cover`}
      />
    );
  }
  const Icon = kind === "photo" ? UserIcon : MusicNotesSimpleIcon;
  return (
    <span
      aria-hidden="true"
      className={`${className} ${shape} grid place-items-center bg-hover text-muted`}
    >
      <Icon className="size-[40%]" />
    </span>
  );
}
