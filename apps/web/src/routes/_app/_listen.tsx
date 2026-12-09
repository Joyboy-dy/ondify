import { Link, Outlet, createFileRoute, useLocation } from "@tanstack/react-router";
import {
  BooksIcon,
  CompassIcon,
  DownloadSimpleIcon,
  GearSixIcon,
  HouseIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react/ssr";
import type { Icon } from "@phosphor-icons/react";
import { isAdmin } from "@ondify/shared";
import { BrandLogo } from "@/components/brand-logo";
import { navItem, sidePanel } from "@/components/side-panel";
import { AccountMenu } from "@/features/listen/account-menu";
import { SearchField } from "@/features/listen/search-field";
import { ShelfList } from "@/features/listen/shelf";
import { useOnline } from "@/lib/use-online";
import { getShelf } from "@/server/listen.functions";

/** The listening space: the sidebar on a computer, a tab bar on a phone, search and account on top. */
export const Route = createFileRoute("/_app/_listen")({
  loader: () => getShelf(),
  component: ListenLayout,
});

const tabItem =
  "flex h-14 min-w-0 flex-1 flex-col items-center justify-center gap-1 text-[11px] leading-[14px] font-medium text-muted no-underline aria-[current=page]:text-text";

/** The page in view gets the filled icon, as in most music apps. */
const label =
  (Glyph: Icon, text: string, size: number) =>
  ({ isActive }: { isActive: boolean }) => (
    <>
      <Glyph size={size} weight={isActive ? "fill" : "regular"} aria-hidden="true" />
      <span className="max-w-full truncate">{text}</span>
    </>
  );

function NavLinks({ tabs }: { tabs: boolean }) {
  // Without network the router cannot load a page: a full load lets the service worker answer.
  const offline = !useOnline();
  const className = tabs ? tabItem : navItem;
  const size = tabs ? 22 : 20;
  return (
    <>
      <Link to="/" className={className} activeOptions={{ exact: true }}>
        {label(HouseIcon, "Accueil", size)}
      </Link>
      <Link
        to="/recherche"
        search={{ q: "" }}
        className={className}
        activeOptions={{ includeSearch: false }}
      >
        {label(MagnifyingGlassIcon, "Rechercher", size)}
      </Link>
      <Link to="/decouvrir" className={className} activeOptions={{ includeSearch: false }}>
        {label(CompassIcon, "Découvrir", size)}
      </Link>
      {/* On a computer the library lives in the sidebar. */}
      {tabs && (
        <Link to="/bibliotheque" className={className}>
          {label(BooksIcon, "Bibliothèque", size)}
        </Link>
      )}
      <Link to="/hors-ligne" reloadDocument={offline} className={className}>
        {label(DownloadSimpleIcon, "Hors ligne", size)}
      </Link>
    </>
  );
}

function ListenLayout() {
  const { viewer } = Route.useRouteContext();
  const shelf = Route.useLoaderData();
  // On a phone the search field takes a whole row: it shows on the search page only.
  const searching = useLocation({ select: (location) => location.pathname === "/recherche" });
  return (
    <div className="flex min-h-svh">
      <aside
        aria-label="Navigation"
        className={`${sidePanel} sticky top-3 m-3 mr-0 hidden h-[calc(100svh-24px)] w-[264px] flex-none flex-col gap-6 px-3 pt-5 pb-3 md:flex`}
      >
        <BrandLogo className="ml-3 block h-9 w-[100px]" />
        <nav aria-label="Principale" className="flex flex-col gap-0.5">
          <NavLinks tabs={false} />
        </nav>
        <ShelfList shelf={shelf} heading="h2" />
        {isAdmin(viewer.role) && (
          <Link to="/admin" className={navItem}>
            <GearSixIcon size={20} aria-hidden="true" />
            Espace admin
          </Link>
        )}
      </aside>
      {/* Centered in the space beside the sidebar, so a wide screen keeps a readable width. */}
      <div className="mx-auto flex w-full max-w-[1400px] min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-3 md:px-8 md:pt-6">
          <BrandLogo className="block h-8 w-[88px] md:hidden" />
          <div
            className={`${searching ? "flex" : "hidden md:flex"} order-last w-full md:order-none md:w-auto md:flex-1`}
          >
            <SearchField />
          </div>
          <div className="ml-auto">
            <AccountMenu viewer={viewer} />
          </div>
        </header>
        <main className="flex flex-col gap-10 px-4 pt-6 pb-[calc(40px+var(--player-space)+var(--nav-space))] md:px-8 md:pt-8">
          <Outlet />
        </main>
      </div>
      <nav
        aria-label="Principale"
        data-tab-bar
        className="fixed inset-x-0 bottom-0 z-30 flex border-t border-line bg-bg/90 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur-xl md:hidden"
      >
        <NavLinks tabs />
      </nav>
    </div>
  );
}
