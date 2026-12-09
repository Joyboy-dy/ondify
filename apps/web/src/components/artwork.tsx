import { MusicNotesSimpleIcon, UserIcon } from "@phosphor-icons/react/ssr";
import type { ImageView } from "@ondify/shared";

/**
 * A cover or an artist photo, or a quiet stand-in while there is none. Decorative: the title
 * or the name next to it says what it is.
 */
export function Artwork({
  image,
  kind,
  className,
}: {
  image: ImageView | null;
  kind: "cover" | "photo";
  className: string;
}) {
  const shape = kind === "photo" ? "rounded-full" : "rounded-xl";
  if (image) {
    return (
      <img
        src={image.url}
        alt=""
        loading="lazy"
        decoding="async"
        className={`${className} ${shape} bg-hover object-cover`}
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
