import { Link, Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  HardDrivesIcon,
  LinkSimpleIcon,
  MicrophoneStageIcon,
  MusicNotesIcon,
  UploadSimpleIcon,
  UsersIcon,
} from "@phosphor-icons/react/ssr";
import { isAdmin } from "@ondify/shared";
import { BrandLogo } from "@/components/brand-logo";

export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context }) => {
    if (!isAdmin(context.viewer.role)) throw redirect({ to: "/" });
  },
  component: AdminLayout,
});

const NAV = [
  { to: "/admin/bibliotheque", label: "Bibliothèque", Icon: MusicNotesIcon, ownerOnly: false },
  { to: "/admin/importer", label: "Importer", Icon: UploadSimpleIcon, ownerOnly: false },
  { to: "/admin/artistes", label: "Artistes", Icon: MicrophoneStageIcon, ownerOnly: false },
  { to: "/admin/invitations", label: "Invitations", Icon: LinkSimpleIcon, ownerOnly: false },
  { to: "/admin/equipe", label: "Équipe", Icon: UsersIcon, ownerOnly: false },
  { to: "/admin/stockage", label: "Stockage", Icon: HardDrivesIcon, ownerOnly: true },
] as const;

const item =
  "flex h-10 items-center gap-3 rounded-[10px] px-3 text-sm leading-5 font-medium text-muted no-underline hover:bg-hover hover:text-text aria-[current=page]:bg-selected aria-[current=page]:text-text";

function AdminLayout() {
  const { viewer } = Route.useRouteContext();
  const nav = NAV.filter((entry) => !entry.ownerOnly || viewer.role === "superadmin");
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      <aside
        aria-label="Administration"
        className="m-3 flex flex-col gap-4 rounded-2xl border border-line bg-surface px-3 pt-5 pb-4 md:mr-0 md:w-64 md:flex-none md:gap-6"
      >
        <div className="ml-3 flex items-baseline gap-2.5">
          <BrandLogo className="block h-[34px] w-[92px]" />
          <span className="text-xs leading-4 text-muted">admin</span>
        </div>
        <nav className="flex flex-wrap gap-0.5 md:flex-col">
          {nav.map(({ to, label, Icon }) => (
            <Link key={to} to={to} className={item}>
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <Link to="/" className={`${item} md:mt-auto`}>
          <ArrowLeftIcon size={20} aria-hidden="true" />
          Retour à l'écoute
        </Link>
      </aside>
      <main className="flex w-full max-w-[1040px] min-w-0 flex-col gap-8 px-6 pt-8 pb-[calc(32px+var(--player-space))] md:px-10">
        <Outlet />
      </main>
    </div>
  );
}
