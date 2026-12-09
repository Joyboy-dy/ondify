-- AlterTable
ALTER TABLE "category" ADD COLUMN     "coverId" TEXT;

-- AlterTable
ALTER TABLE "track" ADD COLUMN     "genreId" TEXT;

-- CreateTable
CREATE TABLE "genre" (
    "id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "nameKey" TEXT NOT NULL,
    "position" INTEGER NOT NULL DEFAULT 0,
    "coverId" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "genre_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "genre_nameKey_key" ON "genre"("nameKey");

-- CreateIndex
CREATE UNIQUE INDEX "genre_coverId_key" ON "genre"("coverId");

-- CreateIndex
CREATE UNIQUE INDEX "category_coverId_key" ON "category"("coverId");

-- CreateIndex
CREATE INDEX "track_genreId_idx" ON "track"("genreId");

-- AddForeignKey
ALTER TABLE "track" ADD CONSTRAINT "track_genreId_fkey" FOREIGN KEY ("genreId") REFERENCES "genre"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "category" ADD CONSTRAINT "category_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "image"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "genre" ADD CONSTRAINT "genre_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "image"("id") ON DELETE SET NULL ON UPDATE CASCADE;


-- Starting genres, in the order of the tiles; the admin renames, reorders or deletes them.
INSERT INTO "genre" ("id", "name", "nameKey", "position") VALUES
  ('genre-pop', 'Pop', 'pop', 1),
  ('genre-rap', 'Rap', 'rap', 2),
  ('genre-rnb', 'R&B', 'r&b', 3),
  ('genre-afro', 'Afro', 'afro', 4),
  ('genre-electro', 'Électro', 'électro', 5),
  ('genre-rock', 'Rock', 'rock', 6),
  ('genre-jazz', 'Jazz', 'jazz', 7),
  ('genre-chill', 'Chill', 'chill', 8),
  ('genre-ambient', 'Ambient', 'ambient', 9),
  ('genre-classique', 'Classique', 'classique', 10);
