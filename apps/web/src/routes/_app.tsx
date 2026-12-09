import { useEffect } from "react";
import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { Toasts } from "@/components/toasts";
import { initLikes } from "@/features/collection/likes";
import { PlayerBar } from "@/features/player/player-bar";
import { initDownloads } from "@/features/offline/downloads";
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
  useEffect(() => initDownloads(viewer.id), [viewer.id]);
  useEffect(() => initLikes(viewer.id), [viewer.id]);
  useEffect(() => {
    // Development pages change on every save: only the built app keeps pages for offline use.
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      navigator.serviceWorker.register("/sw.js").catch(() => undefined);
    }
  }, []);
  return (
    // --player-space keeps the end of each page clear of the floating player.
    <div data-player={playerShown ? "" : undefined} className="min-h-svh">
      <Outlet />
      <PlayerBar />
      <Toasts />
    </div>
  );
}
