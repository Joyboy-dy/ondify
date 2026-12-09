import { useRouter } from "@tanstack/react-router";
import { HeartIcon } from "@phosphor-icons/react/ssr";
import { Toggle } from "@ui-sdk/react/toggle";
import { toast } from "@ui-sdk/react/toast";
import { setLiked, useLiked } from "./likes";

/** A row's action that waits for the pointer on a computer; it stays in view while focused. */
export const rowAction =
  "md:opacity-0 md:group-hover:opacity-100 md:focus-visible:opacity-100 md:aria-expanded:opacity-100";

/** The heart: adds the track to the person's "Titres likés", or takes it out. `quiet`: in a
 *  list row, an empty heart shows on hover only on a computer, and not at all on a phone. */
export function LikeButton({
  trackId,
  title,
  size = 18,
  quiet = false,
  className = "",
}: {
  trackId: string;
  /** Names the heart in a list, where every row has one. */
  title?: string;
  size?: number;
  quiet?: boolean;
  className?: string;
}) {
  const liked = useLiked(trackId);
  const router = useRouter();
  const change = async (like: boolean) => {
    const error = await setLiked(trackId, like);
    if (error) toast(error);
    // The count in the library and the "Titres likés" page follow.
    else void router.invalidate();
  };
  return (
    <Toggle
      aria-label={title ? `J'aime ${title}` : "J'aime"}
      pressed={liked}
      onPressedChange={(pressed) => void change(pressed)}
      className={`grid size-9 flex-none place-items-center rounded-[10px] text-text-2 hover:bg-hover hover:text-text data-pressed:text-accent-text ${quiet && !liked ? `max-md:hidden ${rowAction}` : ""} ${className}`}
    >
      <HeartIcon size={size} weight={liked ? "fill" : "regular"} aria-hidden="true" />
    </Toggle>
  );
}
