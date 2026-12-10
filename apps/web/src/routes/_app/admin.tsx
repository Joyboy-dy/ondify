import { useEffect } from "react";
import { Link, Outlet, createFileRoute, redirect, useRouter } from "@tanstack/react-router";
import {
  ArrowLeftIcon,
  HardDrivesIcon,
  HeadphonesIcon,
  LinkSimpleIcon,
  MicrophoneStageIcon,
  MusicNotesIcon,
  PackageIcon,
  TagIcon,
  UploadSimpleIcon,
  UsersIcon,
  VinylRecordIcon,
} from "@phosphor-icons/react/ssr";
import { isAdmin } from "@ondify/shared";
import { BrandLogo } from "@/components/brand-logo";
import { navItem, sidePanel } from "@/components/side-panel";
import { registerAdminTools } from "@/features/admin/agent-tools";

export const Route = createFileRoute("/_app/admin")({
  beforeLoad: ({ context }) => {
    if (!isAdmin(context.viewer.role)) throw redirect({ to: "/" });
  },
  component: AdminLayout,
});

const NAV = [
  { to: "/admin/bibliotheque", label: "Bibliothèque", Icon: MusicNotesIcon, ownerOnly: false },
  { to: "/admin/importer", label: "Importer", Icon: UploadSimpleIcon, ownerOnly: false },
  { to: "/admin/paquets", label: "Paquets", Icon: PackageIcon, ownerOnly: true },
  { to: "/admin/categories", label: "Catégories", Icon: TagIcon, ownerOnly: false },
  { to: "/admin/genres", label: "Genres", Icon: VinylRecordIcon, ownerOnly: false },
  { to: "/admin/artistes", label: "Artistes", Icon: MicrophoneStageIcon, ownerOnly: false },
  { to: "/admin/invitations", label: "Invitations", Icon: LinkSimpleIcon, ownerOnly: false },
  { to: "/admin/equipe", label: "Équipe", Icon: UsersIcon, ownerOnly: false },
  { to: "/admin/auditeurs", label: "Auditeurs", Icon: HeadphonesIcon, ownerOnly: false },
  { to: "/admin/stockage", label: "Stockage", Icon: HardDrivesIcon, ownerOnly: true },
] as const;

function AdminLayout() {
  const { viewer } = Route.useRouteContext();
  const nav = NAV.filter((entry) => !entry.ownerOnly || viewer.role === "superadmin");
  const router = useRouter();
  // A browser agent (WebMCP) acts through the same routes; the page then shows its changes.
  useEffect(() => registerAdminTools(() => void router.invalidate()), [router]);
  return (
    <div className="flex min-h-svh flex-col md:flex-row">
      {/* Fixed beside the page on a computer: only the content scrolls. */}
      <aside
        aria-label="Administration"
        className={`${sidePanel} m-3 flex flex-col gap-3 px-3 pt-4 pb-3 md:sticky md:top-3 md:mr-0 md:h-[calc(100svh-24px)] md:w-[264px] md:flex-none md:gap-6 md:overflow-y-auto md:pt-5`}
      >
        <div className="flex items-center gap-2.5 pl-3">
          <BrandLogo className="block h-[34px] w-[92px]" />
          <span className="text-xs leading-4 text-muted">admin</span>
          <Link to="/" className={`${navItem} ml-auto md:hidden`}>
            <ArrowLeftIcon size={20} aria-hidden="true" />
            Écoute
          </Link>
        </div>
        {/* One scrolling row on a phone, a column on a computer. */}
        <nav className="rail fade-x -mx-3 flex gap-0.5 px-3 md:mx-0 md:flex-col md:overflow-visible md:px-0 md:[mask-image:none]">
          {nav.map(({ to, label, Icon }) => (
            <Link key={to} to={to} className={navItem}>
              <Icon size={20} aria-hidden="true" />
              {label}
            </Link>
          ))}
        </nav>
        <Link to="/" className={`${navItem} mt-auto hidden md:flex`}>
          <ArrowLeftIcon size={20} aria-hidden="true" />
          Retour à l'écoute
        </Link>
      </aside>
      <main className="min-w-0 flex-1">
        <div className="mx-auto flex w-full max-w-[1080px] flex-col gap-8 px-5 pt-6 pb-[calc(32px+var(--player-space))] md:px-10 md:pt-8">
          <Outlet />
        </div>
      </main>
    </div>
  );
}
