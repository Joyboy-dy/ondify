import { createFileRoute } from "@tanstack/react-router";
import { isAdmin } from "@ondify/shared";
import { AccountBar } from "@/features/auth/account-bar";

export const Route = createFileRoute("/_app/")({
  head: () => ({ meta: [{ title: "Bibliothèque · Ondify" }] }),
  component: HomePage,
});

function HomePage() {
  const { viewer } = Route.useRouteContext();
  return (
    <div className="min-h-svh">
      <AccountBar viewer={viewer} />
      <main className="mx-auto flex max-w-[1040px] flex-col gap-2 px-6 pt-16 pb-10 md:px-10">
        <h1 className="m-0 text-[28px] leading-[34px] font-medium">Bibliothèque</h1>
        <p className="m-0 max-w-[480px] text-muted">
          {isAdmin(viewer.role)
            ? "Rien à écouter pour l'instant. Les morceaux que tu importeras apparaîtront ici."
            : "Rien à écouter pour l'instant. Les morceaux apparaîtront ici dès qu'ils seront ajoutés."}
        </p>
      </main>
    </div>
  );
}
