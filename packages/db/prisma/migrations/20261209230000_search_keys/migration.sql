-- Searches ignore accents and case ("beyonce" finds Beyoncé): each title and artist name keeps
-- a folded copy, written by a trigger whatever code changes the row.
CREATE EXTENSION IF NOT EXISTS unaccent;

ALTER TABLE "track" ADD COLUMN "searchKey" TEXT NOT NULL DEFAULT '';
ALTER TABLE "artist" ADD COLUMN "searchKey" TEXT NOT NULL DEFAULT '';

CREATE FUNCTION ondify_track_search_key() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."searchKey" := lower(unaccent(NEW."title"));
  RETURN NEW;
END $$;

CREATE FUNCTION ondify_artist_search_key() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW."searchKey" := lower(unaccent(NEW."name"));
  RETURN NEW;
END $$;

CREATE TRIGGER track_search_key BEFORE INSERT OR UPDATE OF "title", "searchKey" ON "track"
  FOR EACH ROW EXECUTE FUNCTION ondify_track_search_key();
CREATE TRIGGER artist_search_key BEFORE INSERT OR UPDATE OF "name", "searchKey" ON "artist"
  FOR EACH ROW EXECUTE FUNCTION ondify_artist_search_key();

UPDATE "track" SET "searchKey" = lower(unaccent("title"));
UPDATE "artist" SET "searchKey" = lower(unaccent("name"));
