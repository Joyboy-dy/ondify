import { Link, useNavigate } from "@tanstack/react-router";
import { GearSixIcon, SignOutIcon } from "@phosphor-icons/react/ssr";
import { isAdmin, roleLabels } from "@ondify/shared";
import { BrandLogo } from "@/components/brand-logo";
import { signOut } from "@/lib/api";
import type { Viewer } from "@/server/viewer.functions";

export function AccountBar({ viewer }: { viewer: Viewer }) {
  const navigate = useNavigate();
  const leave = async () => {
    await signOut();
    await navigate({ to: "/connexion" });
  };
  return (
    <header className="flex flex-wrap items-center gap-x-4 gap-y-3 px-6 pt-6 md:px-10">
      <BrandLogo className="block h-8 w-[88px]" />
      <div className="ml-auto flex min-w-0 items-center gap-1">
        <p className="m-0 mr-2 flex min-w-0 flex-col text-right text-sm leading-5">
          <span className="truncate font-medium">{viewer.name}</span>
          <span className="text-xs leading-4 text-muted">{roleLabels[viewer.role]}</span>
        </p>
        {isAdmin(viewer.role) && (
          <Link to="/admin" className="row-action flex items-center gap-2 no-underline">
            <GearSixIcon size={18} aria-hidden="true" />
            <span className="max-[400px]:sr-only">Espace admin</span>
          </Link>
        )}
        <button type="button" onClick={leave} className="row-action flex items-center gap-2">
          <SignOutIcon size={18} aria-hidden="true" />
          <span className="max-[400px]:sr-only">Se déconnecter</span>
        </button>
      </div>
    </header>
  );
}
