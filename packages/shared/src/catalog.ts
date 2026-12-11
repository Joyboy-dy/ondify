import { z } from "zod";
import type { LyricsSummary } from "./lyrics";
import type { TrackStatus } from "./library";

/** Licences a track can carry: the keys are stored, the labels shown. */
export const LICENSES = [
  "personal",
  "free",
  "cc0",
  "cc-by",
  "cc-by-sa",
  "rights-reserved",
] as const;
export type License = (typeof LICENSES)[number];

export const licenseLabels: Record<License, string> = {
  personal: "Création personnelle",
  free: "Libre de droits",
  cc0: "Domaine public (CC0)",
  "cc-by": "Creative Commons BY",
  "cc-by-sa": "Creative Commons BY-SA",
  "rights-reserved": "Tous droits réservés",
};

/** The `key` of the IA category, created by a migration and never deleted. */
export const AI_CATEGORY_KEY = "ai";
/** The `key` of "Recommandé par Ondify": the team's selection, first on the home page. Created by
 *  a migration, never renamed nor deleted. */
export const PICKS_CATEGORY_KEY = "picks";

/** Largest picture an admin can send, for a cover or an artist photo. */
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp"] as const;

/** A stored picture as the interface shows it: its address and its credit line. */
export type ImageView = { url: string; credit: string | null };

/** A picture found online, offered to the admin before anything is copied. */
export type ImageProposal = {
  /** Small preview, loaded from the source while the admin chooses. */
  thumbUrl: string;
  /** The file that is copied into storage once chosen. */
  fullUrl: string;
  /** What the picture is: "Album · Artiste · 2019", or the person's description. */
  label: string;
  sourceUrl: string;
  author: string | null;
  license: string | null;
};

/** `cover` is the picture chosen in the admin; without one, listeners see a mosaic. */
export type CategoryRow = {
  id: string;
  name: string;
  isAi: boolean;
  isPicks: boolean;
  trackCount: number;
  cover: ImageView | null;
};
export type ArtistOption = { id: string; name: string };

/** One line of Admin · Genres; tiles follow `position`. */
export type GenreRow = {
  id: string;
  name: string;
  position: number;
  trackCount: number;
  cover: ImageView | null;
};
export type GenreOption = { id: string; name: string };

/** One line of Admin · Bibliothèque. */
export type LibraryRow = {
  id: string;
  title: string;
  artistName: string | null;
  categoryNames: string[];
  cover: ImageView | null;
  durationMs: number | null;
  status: TrackStatus;
  /** The sheet was saved: listeners can see the track. */
  published: boolean;
  /** Its sheet was saved once, then the track was hidden from listeners. */
  hidden: boolean;
};

/** Rows per page of a long admin list. */
export const ADMIN_PAGE_SIZE = 50;

/** One page of a long list, and how many rows the whole list holds. */
export type Paged<T> = { rows: T[]; total: number; page: number; pageSize: number };

const searchText = z.string().trim().max(100).catch("");
const pageNumber = z.coerce.number().int().min(1).max(100_000).catch(1);

/** `?q=…&page=2`: the address keeps the search and the page, so Back and links work. */
export const listQuerySchema = z.object({
  q: searchText.optional(),
  page: pageNumber.optional(),
});

/** Filters of Admin · Bibliothèque, as they read in the address. */
export const LIBRARY_STATES = ["tous", "a-remplir", "visibles", "equipe", "en-conversion"] as const;
export type LibraryState = (typeof LIBRARY_STATES)[number];
export const LIBRARY_SORTS = ["recents", "titre", "duree"] as const;
export type LibrarySort = (typeof LIBRARY_SORTS)[number];

/** An id in the address; a hand-edited one that is too long is dropped. */
const idParam = z.string().trim().min(1).max(40).optional().catch(undefined);

export const libraryQuerySchema = listQuerySchema.extend({
  etat: z.enum(LIBRARY_STATES).catch("tous").optional(),
  tri: z.enum(LIBRARY_SORTS).catch("recents").optional(),
  genre: idParam,
  categorie: idParam,
  artiste: idParam,
  /** "sans": only tracks without lyrics. */
  paroles: z.enum(["sans"]).optional().catch(undefined),
});
export type LibraryQuery = z.infer<typeof libraryQuerySchema>;

export type Choice = { id: string; name: string };

export type LibraryPage = Paged<LibraryRow> & {
  /** Tracks under each state, for the current search and filters. */
  counts: Record<LibraryState, number>;
  /** What the list is narrowed to, named for the filters' buttons. */
  filters: { genre: Choice | null; category: Choice | null; artist: Choice | null };
};

/** The lists a filter or a bulk action picks from, searched by name a few at a time. */
export const CHOICE_KINDS = ["genres", "categories", "artists"] as const;
export type ChoiceKind = (typeof CHOICE_KINDS)[number];

/** What may change on several tracks at once, deleting aside (agents are offered these). */
export const trackChangeSchema = z.discriminatedUnion("type", [
  z.strictObject({ type: z.literal("show") }),
  z.strictObject({ type: z.literal("hide") }),
  z.strictObject({ type: z.literal("category"), categoryId: z.string().min(1).max(40) }),
  z.strictObject({ type: z.literal("genre"), genreId: z.string().min(1).max(40).nullable() }),
]);

/** Changes made to several tracks at once, from Admin · Bibliothèque (one page at most). */
export const bulkTracksSchema = z
  .strictObject({
    /** The tracks chosen on one page… */
    ids: z.array(z.string().min(1).max(40)).min(1).max(ADMIN_PAGE_SIZE).optional(),
    /** …or every track the list holds with these search and filters, across its pages, */
    filter: libraryQuerySchema.omit({ page: true, tri: true }).optional(),
    /** …with how many the list showed: the action stops if the list holds another number. */
    expected: z.number().int().min(0).optional(),
    action: z.discriminatedUnion("type", [
      ...trackChangeSchema.options,
      z.strictObject({ type: z.literal("delete") }),
    ]),
  })
  .refine(
    (input) =>
      (input.ids === undefined) !== (input.filter === undefined) &&
      (input.filter === undefined) === (input.expected === undefined),
  );
export type BulkTracksInput = z.infer<typeof bulkTracksSchema>;

/** How many tracks changed, and how many were left as they were (a sheet to fill first). */
export type BulkTracksResponse = { changed: number; skipped: number };

export const ARTIST_SORTS = ["nom", "recents", "morceaux"] as const;
export type ArtistSort = (typeof ARTIST_SORTS)[number];

export const artistsQuerySchema = listQuerySchema.extend({
  tri: z.enum(ARTIST_SORTS).catch("nom").optional(),
  /** "sans": only artists without a photo. */
  photo: z.enum(["sans"]).optional().catch(undefined),
});
export type ArtistsQuery = z.infer<typeof artistsQuerySchema>;

export type TrackSheet = {
  id: string;
  title: string;
  originalName: string;
  status: TrackStatus;
  /** Listeners receive an AAC made from the file, not the file itself. */
  converted: boolean;
  audioFormat: string | null;
  durationMs: number | null;
  /** Title, artist and album read from the file, offered as suggestions. */
  tags: { title?: string; artist?: string; album?: string; genre?: string };
  artist: ArtistOption | null;
  genreId: string | null;
  categoryIds: string[];
  isAi: boolean;
  license: License | null;
  published: boolean;
  cover: ImageView | null;
  lyrics: LyricsSummary;
};

export type TrackSheetPage = {
  track: TrackSheet;
  artists: ArtistOption[];
  genres: GenreOption[];
  /** Every category but IA, which follows the "generated by AI" switch. */
  categories: CategoryRow[];
};

export type ArtistRow = { id: string; name: string; photo: ImageView | null; trackCount: number };
export type ArtistsPage = Paged<ArtistRow>;

export type ArtistSheet = {
  id: string;
  name: string;
  bio: string;
  links: string[];
  photo: ImageView | null;
  /** hidden: its sheet was saved once, then it was hidden from listeners. */
  /** The first page of them, by title; `trackTotal` counts them all. */
  tracks: {
    id: string;
    title: string;
    cover: ImageView | null;
    published: boolean;
    hidden: boolean;
  }[];
  trackTotal: number;
};

const name = (max: number) => z.string().trim().min(1).max(max);

export const trackSheetSchema = z.strictObject({
  title: name(200),
  artistId: z.string().min(1).nullable(),
  /** Left out: the genre stays as it is (agents written before genres send none). */
  genreId: z.string().min(1).nullable().optional(),
  isAi: z.boolean(),
  categoryIds: z.array(z.string().min(1)).max(20),
  license: z.enum(LICENSES),
});
export type TrackSheetInput = z.infer<typeof trackSheetSchema>;

export const artistSchema = z.strictObject({
  name: name(120),
  bio: z.string().trim().max(2000),
  links: z.array(z.url({ protocol: /^https?$/ })).max(5),
});
export type ArtistInput = z.infer<typeof artistSchema>;

/** Creating an artist from a track sheet: the name is enough. */
export const artistNameSchema = z.strictObject({ name: name(120) });

export const categorySchema = z.strictObject({ name: name(40) });
export const genreSchema = categorySchema;
export const genreMoveSchema = z.strictObject({ direction: z.enum(["up", "down"]) });

/** Choosing a proposal: the server copies the file and keeps the credit. */
export const imageChoiceSchema = z.strictObject({
  fullUrl: z.url({ protocol: /^https$/ }),
  sourceUrl: z.url({ protocol: /^https$/ }),
  author: z.string().max(300).nullable(),
  license: z.string().max(100).nullable(),
});
export type ImageChoice = z.infer<typeof imageChoiceSchema>;

/** Names are compared without case or surrounding spaces: "Nuit" and " nuit" are one. */
export const nameKey = (value: string) => value.trim().toLocaleLowerCase("fr");

/** "Beyoncé" → "beyonce": how the database folds titles and names for searches (unaccent, lower). */
export const searchFold = (text: string): string =>
  text
    .trim()
    .normalize("NFD")
    .replace(/\p{M}/gu, "")
    .replace(/[œŒ]/g, "oe")
    .replace(/[æÆ]/g, "ae")
    .replace(/ß/g, "ss")
    .toLowerCase();

/**
 * "Damsö — Ipséité" → "damso ipseite": case, accents and punctuation do not count. Folded like
 * `searchFold`, so what the database finds ("coeur" for "Cœur") the ranking keeps.
 */
export const normalize = (text: string): string =>
  searchFold(text)
    .replace(/[^\p{L}\p{N}]+/gu, " ")
    .trim();

/** The people a credit names: "Creepy Nuts, Ayase" and "LiSA feat. Felix" name two each. */
const credited = (name: string) =>
  name
    .split(/[,&;:/]|\s(?:feat\.?|ft\.?|featuring|x|with)\s/i)
    .map(normalize)
    .filter(Boolean);

/** A whole credited name in common: "M" is not "Ondify M", nor "Mina" "Mina Okabe". */
export function sameArtist(a: string, b: string): boolean {
  const names = new Set(credited(a));
  return credited(b).some((name) => names.has(name));
}

/** What tells one recording from another, whatever the file or the platform it came from. */
export type Recording = { title: string; artist: string | null; durationMs: number | null };

/** Same title and a credited artist in common, lengths within 2 s: another cut is not it. */
export function sameRecording(a: Recording, b: Recording): boolean {
  if (!a.artist || !b.artist || a.durationMs === null || b.durationMs === null) return false;
  return (
    Math.abs(a.durationMs - b.durationMs) <= 2000 &&
    normalize(a.title) === normalize(b.title) &&
    sameArtist(a.artist, b.artist)
  );
}

/** The page actually shown: past the last one, the last one. */
export function clampPage(page: number, total: number, pageSize = ADMIN_PAGE_SIZE): number {
  return Math.min(Math.max(1, page), Math.max(1, Math.ceil(total / pageSize)));
}
