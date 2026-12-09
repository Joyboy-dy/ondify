-- AlterTable
ALTER TABLE "playlist" ADD COLUMN     "sharedAt" TIMESTAMP(3);

-- CreateTable
CREATE TABLE "playlist_save" (
    "userId" TEXT NOT NULL,
    "playlistId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "playlist_save_pkey" PRIMARY KEY ("userId","playlistId")
);

-- CreateIndex
CREATE INDEX "playlist_save_playlistId_idx" ON "playlist_save"("playlistId");

-- CreateIndex
CREATE INDEX "playlist_sharedAt_idx" ON "playlist"("sharedAt");

-- AddForeignKey
ALTER TABLE "playlist_save" ADD CONSTRAINT "playlist_save_userId_fkey" FOREIGN KEY ("userId") REFERENCES "user"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "playlist_save" ADD CONSTRAINT "playlist_save_playlistId_fkey" FOREIGN KEY ("playlistId") REFERENCES "playlist"("id") ON DELETE CASCADE ON UPDATE CASCADE;
