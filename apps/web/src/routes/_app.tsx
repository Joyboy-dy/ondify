import { Outlet, createFileRoute, redirect } from "@tanstack/react-router";
import { getViewer } from "@/server/viewer.functions";

/** Everything under this layout needs a signed-in person. */
export const Route = createFileRoute("/_app")({
  beforeLoad: async ({ location }) => {
    const viewer = await getViewer();
    if (!viewer) throw redirect({ to: "/connexion", search: { redirect: location.href } });
    return { viewer };
  },
  component: Outlet,
});
