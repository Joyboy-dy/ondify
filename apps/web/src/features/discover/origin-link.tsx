import { ArrowSquareOutIcon } from "@phosphor-icons/react/ssr";
import { platformNames, type TrackOrigin } from "@ondify/shared";

/** The credit Jamendo asks for on every track: the platform, and a link to the track's page. */
export function OriginLink({ origin, title }: { origin: TrackOrigin; title: string }) {
  return (
    <a
      href={origin.page}
      target="_blank"
      rel="noreferrer"
      aria-label={`Ouvrir « ${title} » sur ${platformNames[origin.platform]}`}
      className="grid size-10 flex-none place-items-center rounded-[10px] text-muted hover:bg-hover hover:text-text"
    >
      <ArrowSquareOutIcon size={18} aria-hidden="true" />
    </a>
  );
}

/** Under the title in the full player: "Sur Jamendo · CC BY-NC 3.0", linked to the track's page. */
export function OriginCredit({ origin }: { origin: TrackOrigin }) {
  return (
    <a
      href={origin.page}
      target="_blank"
      rel="noreferrer"
      className="inline-flex items-center gap-1.5 self-start text-xs leading-4 text-text-2 no-underline hover:text-text hover:underline"
    >
      Sur {platformNames[origin.platform]}
      {origin.license && ` · ${origin.license}`}
      <ArrowSquareOutIcon size={14} aria-hidden="true" />
    </a>
  );
}
