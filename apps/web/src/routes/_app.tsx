import { useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { PlayerBar } from "@/features/player/player-bar";
import { initPlayer, usePlayer } from "@/features/player/player-store";
import { getViewer } from "@/server/viewer.functions";

/** Everything under this layout needs a signed-in person. The player lives here, across pages. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer();
    if (!viewer) throw redirect({ to: "/connexion", search: { redirect: location.href } });
    return { viewer };
  },
  component: AppLayout,
});

function AppLayout() {
  const { viewer } = Route.useRouteContext();
  const playerShown = usePlayer((s) => s.queue !== null);
  useEffect(() => initPlayer(viewer.id), [viewer.id]);
  return (
    // --player-space keeps the end of each page clear of the floating player.
    <div data-player={playerShown ? "" : undefined} className="min-h-svh">
      <Outlet />
      <PlayerBar />
    </div>
  );
}
