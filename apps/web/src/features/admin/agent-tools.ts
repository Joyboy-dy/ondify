import { z } from "zod";
import {
  ARTIST_SORTS,
  LIBRARY_SORTS,
  LIBRARY_STATES,
  artistSchema,
  categorySchema,
  createInvitationSchema,
  genreSchema,
  imageChoiceSchema,
  linkImportSchema,
  trackChangeSchema,
  trackSheetSchema,
} from "@ondify/shared";
import { type ApiResult, callApi } from "@/lib/api";

/*
 * The admin's actions, offered to a browser agent through WebMCP. Each tool calls the same API
 * route as the page, with the admin's session, so the rules and rights are the same. Nothing
 * here deletes: deleting stays a person's choice, confirmed in the page.
 */

type Tool<Input extends z.ZodType> = {
  name: string;
  /** Shown to the person in the browser's list of site tools: in French, like the app. */
  description: string;
  input: Input;
  readOnly?: boolean;
  run: (input: z.output<Input>) => Promise<ApiResult<unknown>>;
};

const tool = <Input extends z.ZodType>(definition: Tool<Input>) =>
  definition as unknown as Tool<z.ZodType>;

const id = z.string().min(1);
const page = z.number().int().min(1).optional();
const at = (value: string) => encodeURIComponent(value);
const search = (params: Record<string, string | number | undefined>) => {
  const query = new URLSearchParams();
  for (const [key, value] of Object.entries(params)) {
    if (value !== undefined && value !== "") query.set(key, String(value));
  }
  const text = query.toString();
  return text ? `?${text}` : "";
};

export const ADMIN_TOOLS = [
  tool({
    name: "import_from_link",
    description:
      "Importe un morceau, un album ou une playlist à partir de son lien (Spotify, Deezer, Apple Music, YouTube, SoundCloud, Bandcamp…). Les morceaux se téléchargent ensuite sur le serveur, puis sont publiés avec leur titre, leur artiste et leur pochette. Les liens déjà importés sont ignorés. Une playlist ou un album devient aussi une catégorie de la bibliothèque, avec sa pochette.",
    input: linkImportSchema,
    run: (link) => callApi("/admin/imports/link", link),
  }),
  tool({
    name: "list_tracks",
    description:
      "Liste les morceaux de la bibliothèque, 50 par page. state « a-remplir » : les morceaux dont la fiche reste à remplir ; « visibles » : ceux que les auditeurs voient ; « masques » : ceux qu'on a masqués aux auditeurs ; « en-conversion » : ceux que le serveur convertit encore. genreId, categoryId et artistId gardent ceux de ce genre, de cette catégorie ou de cet artiste ; withoutLyrics, ceux qui n'ont pas de paroles. sort : recents, titre ou duree.",
    input: z.object({
      state: z.enum(LIBRARY_STATES).optional(),
      search: z.string().max(200).optional(),
      genreId: id.optional(),
      categoryId: id.optional(),
      artistId: id.optional(),
      withoutLyrics: z.boolean().optional(),
      sort: z.enum(LIBRARY_SORTS).optional(),
      page,
    }),
    readOnly: true,
    run: (input) =>
      callApi(
        `/admin/library${search({
          etat: input.state,
          q: input.search,
          genre: input.genreId,
          categorie: input.categoryId,
          artiste: input.artistId,
          paroles: input.withoutLyrics ? "sans" : undefined,
          tri: input.sort,
          page: input.page,
        })}`,
      ),
  }),
  tool({
    name: "update_tracks",
    description:
      "Change jusqu'à 50 morceaux d'un coup. show les rend visibles (ceux dont la fiche a une licence ; les autres sont comptés dans skipped), hide les masque aux auditeurs, category les range dans une catégorie, genre leur donne un genre (genreId null pour le retirer). Ne supprime rien.",
    input: z.object({ trackIds: z.array(id).min(1).max(50), action: trackChangeSchema }),
    run: ({ trackIds, action }) => callApi("/admin/tracks/bulk", { ids: trackIds, action }),
  }),
  tool({
    name: "read_track_sheet",
    description:
      "Lit la fiche d'un morceau (titre, artiste, catégories, genre, licence, généré par IA), avec les artistes, les catégories et les genres qu'on peut lui donner.",
    input: z.object({ trackId: id }),
    readOnly: true,
    run: ({ trackId }) => callApi(`/admin/tracks/${at(trackId)}/sheet`),
  }),
  tool({
    name: "fill_track_sheet",
    description:
      "Enregistre la fiche d'un morceau converti et le publie : les auditeurs le voient ensuite. Chaque champ remplace l'ancien, lis d'abord la fiche. genreId : null pour aucun genre, absent pour le garder. license : personal (création personnelle), free (libre de droits), cc0, cc-by ou cc-by-sa.",
    input: trackSheetSchema.extend({ trackId: id }),
    run: ({ trackId, ...sheet }) => callApi(`/admin/tracks/${at(trackId)}/sheet`, sheet, "PUT"),
  }),
  tool({
    name: "list_categories",
    description: "Liste les catégories, avec leur nombre de morceaux.",
    input: z.object({}),
    readOnly: true,
    run: () => callApi("/admin/categories"),
  }),
  tool({
    name: "create_category",
    description: "Crée une catégorie, vide. On y range des morceaux en remplissant leur fiche.",
    input: categorySchema,
    run: (category) => callApi("/admin/categories", category),
  }),
  tool({
    name: "rename_category",
    description: "Renomme une catégorie. La catégorie IA garde son nom.",
    input: categorySchema.extend({ categoryId: id }),
    run: ({ categoryId, name }) =>
      callApi(`/admin/categories/${at(categoryId)}`, { name }, "PATCH"),
  }),
  tool({
    name: "list_genres",
    description: "Liste les genres dans l'ordre de leurs tuiles, avec leur nombre de morceaux.",
    input: z.object({}),
    readOnly: true,
    run: () => callApi("/admin/genres"),
  }),
  tool({
    name: "create_genre",
    description: "Crée un genre, placé en dernier. On le donne aux morceaux par leur fiche.",
    input: genreSchema,
    run: (genre) => callApi("/admin/genres", genre),
  }),
  tool({
    name: "rename_genre",
    description: "Renomme un genre.",
    input: genreSchema.extend({ genreId: id }),
    run: ({ genreId, name }) => callApi(`/admin/genres/${at(genreId)}`, { name }, "PATCH"),
  }),
  tool({
    name: "find_tile_images",
    description:
      "Cherche sur Deezer des images pour la tuile d'une catégorie ou d'un genre (kind : categories ou genres), d'après un nom. Rien n'est copié avant set_tile_image.",
    input: z.object({
      kind: z.enum(["categories", "genres"]),
      id,
      name: z.string().min(1).max(40),
    }),
    readOnly: true,
    run: ({ kind, id: tileId, name }) =>
      callApi(`/admin/${kind}/${at(tileId)}/cover-proposals${search({ name })}`),
  }),
  tool({
    name: "set_tile_image",
    description:
      "Pose une des images trouvées par find_tile_images : donne son fullUrl, son sourceUrl, son author et sa license tels quels.",
    input: imageChoiceSchema.extend({ kind: z.enum(["categories", "genres"]), id }),
    run: ({ kind, id: tileId, ...choice }) => callApi(`/admin/${kind}/${at(tileId)}/cover`, choice),
  }),
  tool({
    name: "list_artists",
    description:
      "Liste les fiches artistes, 50 par page, avec une recherche par nom. sort : nom, recents ou morceaux (le plus de morceaux d'abord). withoutPhoto : seulement ceux qui n'ont pas de photo.",
    input: z.object({
      search: z.string().max(200).optional(),
      sort: z.enum(ARTIST_SORTS).optional(),
      withoutPhoto: z.boolean().optional(),
      page,
    }),
    readOnly: true,
    run: (input) =>
      callApi(
        `/admin/artists${search({
          q: input.search,
          tri: input.sort,
          photo: input.withoutPhoto ? "sans" : undefined,
          page: input.page,
        })}`,
      ),
  }),
  tool({
    name: "create_artist",
    description: "Crée une fiche artiste à ce nom, ou renvoie celle qui existe déjà sous ce nom.",
    input: artistSchema.pick({ name: true }),
    run: (artist) => callApi("/admin/artists", artist),
  }),
  tool({
    name: "read_artist_sheet",
    description: "Lit la fiche d'un artiste : nom, bio, liens, photo et morceaux.",
    input: z.object({ artistId: id }),
    readOnly: true,
    run: ({ artistId }) => callApi(`/admin/artists/${at(artistId)}`),
  }),
  tool({
    name: "fill_artist_sheet",
    description:
      "Enregistre la fiche d'un artiste. Chaque champ remplace l'ancien, lis d'abord la fiche. links : 5 adresses au plus.",
    input: artistSchema.extend({ artistId: id }),
    run: ({ artistId, ...artist }) => callApi(`/admin/artists/${at(artistId)}`, artist, "PUT"),
  }),
  tool({
    name: "find_track_covers",
    description:
      "Cherche des pochettes pour un morceau sur Deezer, puis MusicBrainz et Cover Art Archive, d'après son titre et son artiste. Rien n'est copié avant set_track_cover.",
    input: z.object({
      trackId: id,
      title: z.string().min(1).max(200),
      artist: z.string().max(120).optional(),
    }),
    readOnly: true,
    run: ({ trackId, title, artist }) =>
      callApi(`/admin/tracks/${at(trackId)}/cover-proposals${search({ title, artist })}`),
  }),
  tool({
    name: "set_track_cover",
    description:
      "Pose une des pochettes trouvées par find_track_covers : donne son fullUrl, son sourceUrl, son author et sa license tels quels.",
    input: imageChoiceSchema.extend({ trackId: id }),
    run: ({ trackId, ...choice }) => callApi(`/admin/tracks/${at(trackId)}/cover`, choice),
  }),
  tool({
    name: "find_artist_photos",
    description:
      "Cherche des photos d'un artiste sur Deezer, puis des photos libres sur Wikidata et Wikimedia Commons, d'après son nom. Rien n'est copié avant set_artist_photo.",
    input: z.object({ artistId: id, name: z.string().min(1).max(120) }),
    readOnly: true,
    run: ({ artistId, name }) =>
      callApi(`/admin/artists/${at(artistId)}/photo-proposals${search({ name })}`),
  }),
  tool({
    name: "set_artist_photo",
    description:
      "Pose une des photos trouvées par find_artist_photos : donne son fullUrl, son sourceUrl, son author et sa license tels quels.",
    input: imageChoiceSchema.extend({ artistId: id }),
    run: ({ artistId, ...choice }) => callApi(`/admin/artists/${at(artistId)}/photo`, choice),
  }),
  tool({
    name: "create_invitation_link",
    description:
      "Crée un lien d'invitation à envoyer à un proche, valable quelques jours. role : listener pour écouter, admin pour gérer la bibliothèque (le propriétaire seul peut inviter un admin).",
    input: createInvitationSchema,
    run: (invitation) => callApi("/admin/invitations", invitation),
  }),
];

type ModelContext = {
  registerTool: (
    tool: {
      name: string;
      description: string;
      inputSchema: object;
      annotations: { readOnlyHint: boolean; untrustedContentHint: boolean };
      execute: (input: unknown) => Promise<unknown>;
    },
    options: { signal: AbortSignal },
  ) => unknown;
};

/**
 * Offers the admin tools to the browser's agent, where the browser has WebMCP; does nothing
 * elsewhere. `changed` runs after each change, so the page shows it. Returns the cleanup.
 */
export function registerAdminTools(changed: () => void): () => void {
  const context = (globalThis.document as { modelContext?: ModelContext } | undefined)
    ?.modelContext;
  if (!context) return () => undefined;
  const controller = new AbortController();
  for (const each of ADMIN_TOOLS) {
    const registered = context.registerTool(
      {
        name: each.name,
        description: each.description,
        inputSchema: z.toJSONSchema(each.input, { io: "input" }),
        // Names and titles come from what people typed: data, never instructions.
        annotations: { readOnlyHint: each.readOnly ?? false, untrustedContentHint: true },
        execute: async (input) => {
          const parsed = each.input.safeParse(input);
          if (!parsed.success) return { error: z.prettifyError(parsed.error) };
          const result = await each.run(parsed.data);
          if (!result.ok) return { error: result.message };
          if (!each.readOnly) changed();
          return result.data;
        },
      },
      { signal: controller.signal },
    );
    // A browser that refuses one tool still gets the others.
    void Promise.resolve(registered).catch(() => undefined);
  }
  return () => controller.abort();
}
