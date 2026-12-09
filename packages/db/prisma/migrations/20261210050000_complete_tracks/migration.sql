-- Tracks imported before automatic completion get one pass: cover, genre and lyrics from open
-- sources, only where they are still empty (the worker never replaces what the admin set).
INSERT INTO "job" ("id", "kind", "payload", "createdAt", "updatedAt")
SELECT gen_random_uuid()::text, 'complete-track', jsonb_build_object('trackId', "id"), now(), now()
FROM "track"
WHERE "status" = 'READY' AND ("lyrics" IS NULL OR "genreId" IS NULL OR "coverId" IS NULL);
