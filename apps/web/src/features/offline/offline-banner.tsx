import { Link, useLocation } from "@tanstack/react-router";
import { WifiSlashIcon } from "@phosphor-icons/react/ssr";
import { useOnline } from "@/lib/use-online";

/** Without network, says so on every listening page and leads to what still plays. */
export function OfflineBanner() {
  const online = useOnline();
  // Hors ligne says it in its own words.
  const here = useLocation({ select: (location) => location.pathname === "/hors-ligne" });
  if (online || here) return null;
  return (
    <div
      role="status"
      className="flex items-center gap-3 rounded-xl border border-line px-4 py-3 text-sm leading-5"
    >
      <WifiSlashIcon size={20} aria-hidden="true" className="flex-none text-muted" />
      <span className="flex min-w-0 flex-1 flex-col">
        <span className="font-medium">Pas de réseau</span>
        <span className="text-text-2">Tes morceaux téléchargés se lisent toujours.</span>
      </span>
      {/* Without network the router cannot load a page: a full load lets the service worker answer. */}
      <Link
        to="/hors-ligne"
        reloadDocument
        className="flex-none rounded-lg px-3 py-2 font-medium text-accent-text no-underline hover:bg-hover"
      >
        Voir
      </Link>
    </div>
  );
}
