import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type {
  ArtistPage,
  CategoryPage,
  DiscoverPage,
  GenreCovers,
  HomePage,
  PlatformSearch,
  SearchPage,
  Shelf,
} from "@ondify/shared";
import { getFromApi } from "./api";

const id = z.string().min(1).max(64);

export const getShelf = createServerFn({ method: "GET" }).handler(
  async (): Promise<Shelf> =>
    (await getFromApi<Shelf>("/shelf")) ?? { categories: [], artists: [] },
);

export const getHome = createServerFn({ method: "GET" }).handler(
  async (): Promise<HomePage> => (await getFromApi<HomePage>("/home")) ?? { recent: [], ai: null },
);

/** The library's half of a search: it answers at once. */
export const searchCatalog = createServerFn({ method: "GET" })
  .validator(z.string().max(100))
  .handler(
    async ({ data }): Promise<SearchPage> =>
      (await getFromApi<SearchPage>(`/search?q=${encodeURIComponent(data)}`)) ?? {
        best: null,
        tracks: [],
        artists: [],
        categories: [],
      },
  );

/** The platforms' half, which can take seconds. Null when the API does not answer. */
export const searchPlatforms = createServerFn({ method: "GET" })
  .validator(z.string().max(100))
  .handler(({ data }) =>
    getFromApi<PlatformSearch>(`/discover/search?q=${encodeURIComponent(data)}`),
  );

/** No shelf when the API does not answer: the page says so. */
export const getDiscover = createServerFn({ method: "GET" })
  .validator(z.string().max(20))
  .handler(
    async ({ data }): Promise<DiscoverPage> =>
      (await getFromApi<DiscoverPage>(`/discover?genre=${encodeURIComponent(data)}`)) ?? {
        shelves: [],
      },
  );

/** Covers of this week's tracks for the genre tiles; none when the platform does not answer. */
export const getGenreCovers = createServerFn({ method: "GET" }).handler(
  async (): Promise<GenreCovers> => (await getFromApi<GenreCovers>("/discover/genres")) ?? {},
);

/** Null when the category is gone: the page says so. */
export const getCategory = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<CategoryPage>(`/categories/${encodeURIComponent(data)}`));

/** Null when the artist is gone, or when another platform does not answer: the page says so. */
export const getArtist = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<ArtistPage>(`/artists/${encodeURIComponent(data)}`));
