import { CircleNotchIcon } from "@phosphor-icons/react/ssr";

/** Shown in place of a page whose data takes more than a second (another platform answering
 *  slowly), so a click never looks ignored. */
export function PagePending() {
  return (
    <div role="status" className="grid place-items-center px-6 py-24 text-muted">
      <CircleNotchIcon
        size={28}
        aria-hidden="true"
        className="animate-spin motion-reduce:animate-none"
      />
      <span className="sr-only">Chargement…</span>
    </div>
  );
}
