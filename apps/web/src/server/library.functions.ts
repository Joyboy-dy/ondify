import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import type {
  ArtistRow,
  ArtistSheet,
  ImportsPage,
  LibraryPage,
  StorageInfo,
  TrackSheetPage,
} from "@ondify/shared";
import { getFromApi } from "./api";

export const getImports = createServerFn({ method: "GET" }).handler(
  async (): Promise<ImportsPage> =>
    (await getFromApi<ImportsPage>("/admin/imports")) ?? {
      rows: [],
      usage: { usedBytes: 0, quotaBytes: 0 },
    },
);

export const getStorage = createServerFn({ method: "GET" }).handler(() =>
  getFromApi<StorageInfo>("/admin/storage"),
);

const id = z.string().min(1).max(64);

export const getLibrary = createServerFn({ method: "GET" }).handler(
  async (): Promise<LibraryPage> =>
    (await getFromApi<LibraryPage>("/admin/library")) ?? { tracks: [], categories: [] },
);

/** Null when the track is gone: the page says so. */
export const getTrackSheet = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) =>
    getFromApi<TrackSheetPage>(`/admin/tracks/${encodeURIComponent(data)}/sheet`),
  );

export const getArtists = createServerFn({ method: "GET" }).handler(
  async () => (await getFromApi<ArtistRow[]>("/admin/artists")) ?? [],
);

export const getArtistSheet = createServerFn({ method: "GET" })
  .validator(id)
  .handler(({ data }) => getFromApi<ArtistSheet>(`/admin/artists/${encodeURIComponent(data)}`));
