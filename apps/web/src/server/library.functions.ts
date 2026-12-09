import { createServerFn } from "@tanstack/react-start";
import type { ImportsPage, StorageInfo } from "@ondify/shared";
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
