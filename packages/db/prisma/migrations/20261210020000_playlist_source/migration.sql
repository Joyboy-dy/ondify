-- AlterEnum
ALTER TYPE "ImageSource" ADD VALUE 'SPOTIFY';

-- AlterTable
ALTER TABLE "playlist" ADD COLUMN     "sourceUrl" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "playlist_ownerId_sourceUrl_key" ON "playlist"("ownerId", "sourceUrl");
