-- Import by link: Reclip downloads the file, then the track is processed like an upload.
ALTER TYPE "TrackStatus" ADD VALUE 'DOWNLOADING' AFTER 'UPLOADING';

ALTER TABLE "track" ADD COLUMN "sourceUrl" TEXT,
ADD COLUMN "sourceItem" INTEGER;

CREATE INDEX "track_sourceUrl_idx" ON "track"("sourceUrl");
