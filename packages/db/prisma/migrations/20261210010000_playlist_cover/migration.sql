-- AlterTable
ALTER TABLE "playlist" ADD COLUMN     "coverId" TEXT,
ADD COLUMN     "tone" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "playlist_coverId_key" ON "playlist"("coverId");

-- AddForeignKey
ALTER TABLE "playlist" ADD CONSTRAINT "playlist_coverId_fkey" FOREIGN KEY ("coverId") REFERENCES "image"("id") ON DELETE SET NULL ON UPDATE CASCADE;
