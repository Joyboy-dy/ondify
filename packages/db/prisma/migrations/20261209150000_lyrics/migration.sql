-- CreateEnum
CREATE TYPE "LyricsAlign" AS ENUM ('PENDING', 'DONE', 'FAILED');

-- AlterTable
ALTER TABLE "track" ADD COLUMN     "lyrics" TEXT,
ADD COLUMN     "lyricsAlign" "LyricsAlign",
ADD COLUMN     "lyricsDoubts" INTEGER[] DEFAULT ARRAY[]::INTEGER[];
