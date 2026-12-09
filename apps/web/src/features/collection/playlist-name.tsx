import { useRef, useState } from "react";
import { PencilSimpleIcon } from "@phosphor-icons/react/ssr";
import { toast } from "@ui-sdk/react/toast";
import { IconTip } from "@/components/icon-tip";
import { collectionTitle } from "@/features/listen/collection-header";

const NAME_MAX = 60;

/**
 * A playlist's name, renamed where it stands: a click on it or on the pencil, then Enter or a
 * click elsewhere keeps it, Escape leaves it as it was. `rename` returns the error to show, or
 * null.
 */
export function PlaylistName({
  name,
  rename,
}: {
  name: string;
  rename: (name: string) => Promise<string | null>;
}) {
  const [editing, setEditing] = useState(false);
  // The new name shows at once, while the page reloads with it.
  const [pending, setPending] = useState<string | null>(null);
  const [shownName, setShownName] = useState(name);
  if (shownName !== name) {
    setShownName(name);
    setPending(null);
  }
  const cancelled = useRef(false);

  const finish = async (text: string) => {
    setEditing(false);
    const next = text.trim();
    if (cancelled.current || next === "" || next === name) return;
    setPending(next);
    const error = await rename(next);
    if (error) {
      setPending(null);
      toast(error);
    }
  };

  if (editing) {
    return (
      <input
        aria-label="Nom de la playlist"
        defaultValue={pending ?? name}
        maxLength={NAME_MAX}
        autoComplete="off"
        autoFocus
        onFocus={(event) => event.currentTarget.select()}
        onKeyDown={(event) => {
          if (event.key === "Enter") event.currentTarget.blur();
          if (event.key === "Escape") {
            cancelled.current = true;
            event.currentTarget.blur();
          }
        }}
        onBlur={(event) => void finish(event.currentTarget.value)}
        className={`${collectionTitle} w-full min-w-0 border-0 border-b border-text/15 bg-transparent p-0 text-text outline-none focus:border-text/35`}
      />
    );
  }
  const start = () => {
    cancelled.current = false;
    setEditing(true);
  };
  return (
    <div className="group/name flex min-w-0 items-center gap-2">
      {/* A click on the name renames it, as in music apps; the pencil is the keyboard's way. */}
      <h1 onClick={start} className={`${collectionTitle} min-w-0 cursor-text`}>
        {pending ?? name}
      </h1>
      <IconTip
        label="Renommer"
        onClick={start}
        className="grid size-9 flex-none place-items-center rounded-full text-text-2 opacity-0 group-hover/name:opacity-100 hover:bg-hover hover:text-text focus-visible:opacity-100 [@media(hover:none)]:opacity-100"
      >
        <PencilSimpleIcon size={20} aria-hidden="true" />
      </IconTip>
    </div>
  );
}
