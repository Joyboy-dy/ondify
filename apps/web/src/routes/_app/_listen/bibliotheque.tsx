import { createFileRoute, getRouteApi } from "@tanstack/react-router";
import { ShelfList } from "@/features/listen/shelf";

/** On phones the sidebar is hidden: the library gets its own page. */
export const Route = createFileRoute("/_app/_listen/bibliotheque")({
  head: () => ({ meta: [{ title: "Bibliothèque · Ondify" }] }),
  component: LibraryPage,
});

const layout = getRouteApi("/_app/_listen");

function LibraryPage() {
  return <ShelfList shelf={layout.useLoaderData()} heading="h1" />;
}
