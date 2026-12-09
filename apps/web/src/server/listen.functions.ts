import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type {
  ArtistPage,
  CategoryPage,
  DiscoverPage,
  HomePage,
  SearchResults,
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

export const searchCatalog = createServerFn({ method: "GET" })
  .validator(z.string().max(100))
  .handler(
    async ({ data }): Promise<SearchResults> =>
      (await getFromApi<SearchResults>(`/search?q=${encodeURIComponent(data)}`)) ?? {
        tracks: [],
        artists: [],
      },
  );

/** No shelf when the API does not answer: the page says so. */
export const getDiscover = createServerFn({ method: "GET" })
  .validator(z.object({ genre: z.string().max(20), q: z.string().max(100) }))
  .handler(
    async ({ data }): Promise<DiscoverPage> =>
      (await getFromApi<DiscoverPage>(`/discover?${new URLSearchParams(data).toString()}`)) ?? {
        shelves: [],
      },
  );

/** Null when the category is gone: the page says so. */
export const getCategory = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<CategoryPage>(`/categories/${encodeURIComponent(data)}`));

/** Null when the artist is gone: the page says so. */
export const getArtist = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<ArtistPage>(`/artists/${encodeURIComponent(data)}`));
