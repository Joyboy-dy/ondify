import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  LIBRARY_PAGE_SIZE,
  LIBRARY_TYPES,
  listQuerySchema,
  type ArtistPage,
  type CategoryPage,
  type ExplorePage,
  type GenrePage,
  type GenreTile,
  type HomePage,
  type LibraryItem,
  type Paged,
  type PlaylistPage,
  type SearchPage,
  type Shelf,
  type TrackCard,
} from "@ondify/shared";
import { getFromApi } from "./api";

const id = z.string().min(1).max(64);

export const getShelf = createServerFn({ method: "GET" }).handler(
  async (): Promise<Shelf> =>
    (await getFromApi<Shelf>("/shelf")) ?? {
      categories: [],
      artists: [],
      playlists: [],
      likedCount: 0,
      totals: { playlists: 0, categories: 0, artists: 0 },
    },
);

export const getHome = createServerFn({ method: "GET" }).handler(
  async (): Promise<HomePage> =>
    (await getFromApi<HomePage>("/home")) ?? {
      recent: [],
      picks: null,
      ai: null,
      categories: [],
      genres: [],
      artists: [],
      shared: [],
    },
);

export const getExplore = createServerFn({ method: "GET" }).handler(
  async (): Promise<ExplorePage> =>
    (await getFromApi<ExplorePage>("/explore")) ?? {
      genres: [],
      categories: [],
      artists: [],
      totals: { genres: 0, categories: 0, artists: 0 },
    },
);

const pageQuery = (path: string, { q = "", page = 1 }: { q?: string; page?: number }) =>
  `${path}?${new URLSearchParams({ q, page: String(page) })}`;

const emptyPage = (page = 1) => ({ rows: [], total: 0, page, pageSize: LIBRARY_PAGE_SIZE });

export const getLibrary = createServerFn({ method: "GET" })
  .validator(listQuerySchema.extend({ type: z.enum(LIBRARY_TYPES) }))
  .handler(
    async ({ data }): Promise<Paged<LibraryItem>> =>
      (await getFromApi<Paged<LibraryItem>>(pageQuery(`/library/${data.type}`, data))) ??
      emptyPage(data.page),
  );

export const getGenres = createServerFn({ method: "GET" })
  .validator(listQuerySchema)
  .handler(
    async ({ data }): Promise<Paged<GenreTile>> =>
      (await getFromApi<Paged<GenreTile>>(pageQuery("/genres", data))) ?? emptyPage(data.page),
  );

export const searchCatalog = createServerFn({ method: "GET" })
  .validator(z.string().max(100))
  .handler(
    async ({ data }): Promise<SearchPage> =>
      (await getFromApi<SearchPage>(`/search?q=${encodeURIComponent(data)}`)) ?? {
        best: null,
        tracks: [],
        artists: [],
        categories: [],
        genres: [],
      },
  );

/** Null when the category is gone: the page says so. */
export const getCategory = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<CategoryPage>(`/categories/${encodeURIComponent(data)}`));

/** Null when the genre is gone: the page says so. */
export const getGenre = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<GenrePage>(`/genres/${encodeURIComponent(data)}`));

/** Null when the artist is gone: the page says so. */
export const getArtist = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<ArtistPage>(`/artists/${encodeURIComponent(data)}`));

export const getLikedTracks = createServerFn({ method: "GET" }).handler(
  async (): Promise<TrackCard[]> => (await getFromApi<TrackCard[]>("/likes")) ?? [],
);

/** Null when the playlist is gone, or someone else's: the page says so. */
export const getPlaylist = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<PlaylistPage>(`/playlists/${encodeURIComponent(data)}`));
