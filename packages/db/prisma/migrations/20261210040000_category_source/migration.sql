-- A pasted list (a playlist, an album) becomes a category of the library, seen by every
-- listener, instead of a playlist of the admin who pasted it.
ALTER TABLE "category" ADD COLUMN "sourceUrl" TEXT;
CREATE UNIQUE INDEX "category_sourceUrl_key" ON "category"("sourceUrl");

-- The lists already imported move over: one category per link, named like its playlist. A
-- category of the same name already there takes their tracks instead.
INSERT INTO "category" ("id", "name", "nameKey", "coverId", "sourceUrl", "createdAt")
SELECT DISTINCT ON (p."sourceUrl")
  p."id", left(trim(p."name"), 40), lower(left(trim(p."name"), 40)), p."coverId", p."sourceUrl", p."createdAt"
FROM "playlist" p
WHERE p."sourceUrl" IS NOT NULL
ORDER BY p."sourceUrl", p."createdAt"
ON CONFLICT DO NOTHING;

INSERT INTO "_CategoryToTrack" ("A", "B")
SELECT c."id", pt."trackId"
FROM "playlist" p
JOIN "playlist_track" pt ON pt."playlistId" = p."id"
JOIN LATERAL (
  SELECT "id" FROM "category"
  WHERE "sourceUrl" = p."sourceUrl" OR "nameKey" = lower(left(trim(p."name"), 40))
  ORDER BY ("sourceUrl" IS NOT DISTINCT FROM p."sourceUrl") DESC
  LIMIT 1
) c ON true
WHERE p."sourceUrl" IS NOT NULL
ON CONFLICT DO NOTHING;

-- shortcut: a moved playlist whose cover no category took (same name as an existing category)
-- leaves that picture stored; remove it from the admin's images if it ever happens.
DELETE FROM "playlist" WHERE "sourceUrl" IS NOT NULL;

DROP INDEX "playlist_ownerId_sourceUrl_key";
ALTER TABLE "playlist" DROP COLUMN "sourceUrl";
