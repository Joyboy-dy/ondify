import { Link, Outlet, createFileRoute } from "@tanstack/react-router";
import {
  BooksIcon,
  CompassIcon,
  DownloadSimpleIcon,
  GearSixIcon,
  HouseIcon,
  MagnifyingGlassIcon,
} from "@phosphor-icons/react/ssr";
import { isAdmin } from "@ondify/shared";
import { BrandLogo } from "@/components/brand-logo";
import { AccountMenu } from "@/features/listen/account-menu";
import { SearchField } from "@/features/listen/search-field";
import { ShelfList } from "@/features/listen/shelf";
import { useOnline } from "@/lib/use-online";
import { getShelf } from "@/server/listen.functions";

/** The listening space: sidebar with the library, search and account on top. */
export const Route = createFileRoute("/_app/_listen")({
  loader: () => getShelf(),
  component: ListenLayout,
});

const item =
  "flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm leading-5 font-medium text-text-2 no-underline hover:bg-hover hover:text-text aria-[current=page]:bg-selected aria-[current=page]:text-text";

function ListenLayout() {
  const { viewer } = Route.useRouteContext();
  const shelf = Route.useLoaderData();
  // Without network the router cannot load a page: a full load lets the service worker answer.
  const offline = !useOnline();
  const admin = isAdmin(viewer.role) && (
    <Link to="/admin" className={item}>
      <GearSixIcon size={20} aria-hidden="true" />
      Espace admin
    </Link>
  );
  return (
    <div className="flex min-h-svh">
      <aside
        aria-label="Navigation"
        className="glass sticky top-3 m-3 mr-0 hidden h-[calc(100svh-24px-var(--player-space))] w-[264px] flex-none flex-col gap-6 rounded-2xl px-3 pt-5 pb-4 md:flex"
      >
        <BrandLogo className="ml-3 block h-9 w-[100px]" />
        <nav aria-label="Principale" className="flex flex-col gap-0.5">
          <Link to="/" className={item} activeOptions={{ exact: true }}>
            <HouseIcon size={20} aria-hidden="true" />
            Accueil
          </Link>
          <Link
            to="/recherche"
            search={{ q: "" }}
            className={item}
            activeOptions={{ includeSearch: false }}
          >
            <MagnifyingGlassIcon size={20} aria-hidden="true" />
            Rechercher
          </Link>
          <Link to="/decouvrir" className={item} activeOptions={{ includeSearch: false }}>
            <CompassIcon size={20} aria-hidden="true" />
            Découvrir
          </Link>
          <Link to="/hors-ligne" reloadDocument={offline} className={item}>
            <DownloadSimpleIcon size={20} aria-hidden="true" />
            Hors ligne
          </Link>
        </nav>
        <ShelfList shelf={shelf} heading="h2" />
        {admin}
      </aside>
      {/* Centered in the space beside the sidebar, so a wide screen keeps a readable width. */}
      <div className="mx-auto flex w-full max-w-[1400px] min-w-0 flex-1 flex-col">
        <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-4 pt-4 md:px-8 md:pt-6">
          <BrandLogo className="block h-8 w-[88px] md:hidden" />
          <div className="order-last flex w-full md:order-none md:w-auto md:flex-1">
            <SearchField />
          </div>
          <div className="ml-auto flex items-center gap-1">
            <nav aria-label="Principale" className="flex md:hidden">
              <Link to="/" className={item} activeOptions={{ exact: true }} aria-label="Accueil">
                <HouseIcon size={20} aria-hidden="true" />
              </Link>
              <Link to="/bibliotheque" className={item} aria-label="Bibliothèque">
                <BooksIcon size={20} aria-hidden="true" />
              </Link>
              <Link
                to="/decouvrir"
                className={item}
                activeOptions={{ includeSearch: false }}
                aria-label="Découvrir"
              >
                <CompassIcon size={20} aria-hidden="true" />
              </Link>
              <Link
                to="/hors-ligne"
                reloadDocument={offline}
                className={item}
                aria-label="Hors ligne"
              >
                <DownloadSimpleIcon size={20} aria-hidden="true" />
              </Link>
            </nav>
            <AccountMenu viewer={viewer} />
          </div>
        </header>
        <main className="flex flex-col gap-10 px-4 pt-8 pb-[calc(40px+var(--player-space))] md:px-8">
          <Outlet />
        </main>
      </div>
    </div>
  );
}
