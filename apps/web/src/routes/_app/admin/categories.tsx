import { createFileRoute } from "@tanstack/react-router";
import { TileManager } from "@/features/admin/tile-manager";
import { getCategories } from "@/server/library.functions";

export const Route = createFileRoute("/_app/admin/categories")({
  loader: () => getCategories(),
  head: () => ({ meta: [{ title: "Catégories · Admin · Ondify" }] }),
  component: CategoriesPage,
});

const TEXTS = {
  title: "Catégories",
  intro:
    "Elles classent la bibliothèque des auditeurs. Un morceau peut en avoir plusieurs. Sans image, une catégorie montre les pochettes de ses morceaux.",
  newLabel: "Nouvelle catégorie",
  renameTitle: "Renommer la catégorie",
  empty: "Aucune catégorie pour l'instant.",
  listLabel: "Liste des catégories",
  searchLabel: "Chercher une catégorie",
  deleteTitle: (name: string) => `Supprimer la catégorie ${name} ?`,
  deleteDescription:
    "Les morceaux restent dans la bibliothèque. Ils quittent seulement cette catégorie.",
};

function CategoriesPage() {
  const categories = Route.useLoaderData();
  return (
    <TileManager
      kind="categories"
      texts={TEXTS}
      tiles={categories.map((category) => ({
        ...category,
        locked: category.isAi
          ? "suit la case « Généré par IA »"
          : category.isPicks
            ? "à la une de l'accueil"
            : undefined,
      }))}
    />
  );
}
