import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import {
  artistsQuerySchema,
  libraryQuerySchema,
  listQuerySchema,
  type ArtistSheet,
  type ArtistsPage,
  type CategoryRow,
  type GenreRow,
  type ImportsPage,
  type LibraryPage,
  type StorageInfo,
  type TrackLyricsPage,
  type TrackSheetPage,
} from "@ondify/shared";
import { getFromApi } from "./api";

export const getStorage = createServerFn({ method: "GET" }).handler(() =>
  getFromApi<StorageInfo>("/admin/storage"),
);

const id = z.string().min(1).max(64);

/** `?q=nuit&page=2` from the values that are set. */
function queryString(values: Record<string, string | number | undefined>): string {
  const params = new URLSearchParams();
  for (const [key, value] of Object.entries(values)) {
    if (value !== undefined && value !== "") params.set(key, String(value));
  }
  const text = params.toString();
  return text ? `?${text}` : "";
}

const emptyPage = { rows: [], total: 0, page: 1, pageSize: 50 };

export const getImports = createServerFn({ method: "GET" })
  .validator(listQuerySchema.pick({ page: true }))
  .handler(
    async ({ data }): Promise<ImportsPage> =>
      (await getFromApi<ImportsPage>(`/admin/imports${queryString(data)}`)) ?? {
        ...emptyPage,
        usage: { usedBytes: 0, quotaBytes: 0 },
        failed: 0,
        linkImport: false,
      },
  );

export const getLibrary = createServerFn({ method: "GET" })
  .validator(libraryQuerySchema)
  .handler(
    async ({ data }): Promise<LibraryPage> =>
      (await getFromApi<LibraryPage>(`/admin/library${queryString(data)}`)) ?? {
        ...emptyPage,
        counts: { tous: 0, "a-remplir": 0, visibles: 0, masques: 0, "en-conversion": 0 },
        filters: { genre: null, category: null, artist: null },
      },
  );

export const getCategories = createServerFn({ method: "GET" }).handler(
  async () => (await getFromApi<CategoryRow[]>("/admin/categories")) ?? [],
);

export const getGenres = createServerFn({ method: "GET" }).handler(
  async () => (await getFromApi<GenreRow[]>("/admin/genres")) ?? [],
);

/** Null when the track is gone: the page says so. */
export const getTrackSheet = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) =>
    getFromApi<TrackSheetPage>(`/admin/tracks/${encodeURIComponent(data)}/sheet`),
  );

/** Null when the track is gone or still being converted: the page says so. */
export const getTrackLyrics = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) =>
    getFromApi<TrackLyricsPage>(`/admin/tracks/${encodeURIComponent(data)}/lyrics`),
  );

export const getArtists = createServerFn({ method: "GET" })
  .validator(artistsQuerySchema)
  .handler(
    async ({ data }): Promise<ArtistsPage> =>
      (await getFromApi<ArtistsPage>(`/admin/artists${queryString(data)}`)) ?? emptyPage,
  );

export const getArtistSheet = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<ArtistSheet>(`/admin/artists/${encodeURIComponent(data)}`));
