import { Link, useNavigate } from "@tanstack/react-router";
import { isAdmin, roleLabels } from "@ondify/shared";
import {
  Menu,
  MenuContent,
  MenuGroup,
  MenuGroupLabel,
  MenuItem,
  MenuTrigger,
} from "@ui-sdk/react/menu";
import { toast } from "@ui-sdk/react/toast";
import { Face } from "@/components/face";
import { menuContent, menuItem as item } from "@/components/menu-styles";
import { clearDevice } from "@/features/offline/downloads";
import { stopPlayer } from "@/features/player/player-store";
import { signOut } from "@/lib/api";
import type { Viewer } from "@/server/viewer.functions";

export function AccountMenu({ viewer }: { viewer: Viewer }) {
  const navigate = useNavigate();
  const leave = async () => {
    // Without the server the session would stay open: the downloads are not wiped for nothing.
    if (!(await signOut())) {
      return void toast("Impossible de te déconnecter sans connexion. Réessaie dans un instant.");
    }
    stopPlayer();
    await clearDevice();
    await navigate({ to: "/connexion" });
  };
  return (
    <Menu>
      <MenuTrigger
        aria-label="Mon compte"
        className="size-10 flex-none rounded-full border-0 bg-transparent p-0 hover:opacity-90"
      >
        <Face seed={viewer.id} className="block size-10" />
      </MenuTrigger>
      <MenuContent className={menuContent}>
        <MenuGroup>
          <MenuGroupLabel className="flex flex-col px-3 pt-2 pb-3 text-sm leading-5">
            <span className="truncate font-medium">{viewer.name}</span>
            <span className="text-xs leading-4 text-muted">{roleLabels[viewer.role]}</span>
          </MenuGroupLabel>
          {isAdmin(viewer.role) && (
            <MenuItem render={<Link to="/admin" />} className={item}>
              Espace admin
            </MenuItem>
          )}
          <MenuItem onSelect={leave} className={item}>
            Se déconnecter
          </MenuItem>
        </MenuGroup>
      </MenuContent>
    </Menu>
  );
}
