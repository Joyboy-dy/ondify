import { redirect } from "@tanstack/react-router";
import { getViewer } from "@/server/viewer.functions";

/** Sign-in, invitation and first-account pages are for people without a session. */
export async function leaveIfSignedIn(to = "/") {
  if (await getViewer()) throw redirect({ href: to });
}
