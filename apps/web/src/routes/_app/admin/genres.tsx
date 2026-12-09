import { createFileRoute } from "@tanstack/react-router";
import { TileManager } from "@/features/admin/tile-manager";
import { getGenres } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/genres")({
  loader: () => getGenres(),
  head: () => ({ meta: [{ title: "Genres · Admin · Ondify" }] }),
  component: GenresPage,
});

const TEXTS = {
  title: "Genres",
  intro:
    "Un morceau a un genre au plus, repris du fichier quand il y figure. Les tuiles suivent cet ordre dans Rechercher et à l'Accueil ; un genre sans morceau visible n'y apparaît pas.",
  newLabel: "Nouveau genre",
  renameTitle: "Renommer le genre",
  empty: "Aucun genre pour l'instant.",
  listLabel: "Liste des genres",
  searchLabel: "Chercher un genre",
  deleteTitle: (name: string) => `Supprimer le genre ${name} ?`,
  deleteDescription: "Les morceaux restent dans la bibliothèque. Ils perdent seulement ce genre.",
};

function GenresPage() {
  return <TileManager kind="genres" texts={TEXTS} tiles={Route.useLoaderData()} ordered />;
}
