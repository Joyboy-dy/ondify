-- CreateEnum
CREATE TYPE "TrackStatus" AS ENUM ('UPLOADING', 'PROCESSING', 'READY', 'FAILED');

-- CreateEnum
CREATE TYPE "JobStatus" AS ENUM ('PENDING', 'RUNNING', 'DONE', 'FAILED');

-- CreateTable
CREATE TABLE "track" (
    "id" TEXT NOT NULL,
    "status" "TrackStatus" NOT NULL DEFAULT 'UPLOADING',
    "title" TEXT NOT NULL,
    "originalName" TEXT NOT NULL,
    "sourceFormat" TEXT NOT NULL,
    "sourceBytes" BIGINT NOT NULL,
    "fingerprint" TEXT,
    "audioKey" TEXT,
    "audioFormat" TEXT,
    "audioBytes" BIGINT,
    "coverKey" TEXT,
    "storedBytes" BIGINT NOT NULL,
    "durationMs" INTEGER,
    "progress" INTEGER NOT NULL DEFAULT 0,
    "tags" JSONB,
    "isAi" BOOLEAN NOT NULL DEFAULT false,
    "error" TEXT,
    "createdById" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "track_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "job" (
    "id" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "payload" JSONB NOT NULL,
    "status" "JobStatus" NOT NULL DEFAULT 'PENDING',
    "attempts" INTEGER NOT NULL DEFAULT 0,
    "runAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lockedAt" TIMESTAMP(3),
    "error" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "job_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "app_settings" (
    "id" INTEGER NOT NULL DEFAULT 1,
    "quotaBytes" BIGINT NOT NULL DEFAULT 10737418240,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "app_settings_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "track_fingerprint_key" ON "track"("fingerprint");

-- CreateIndex
CREATE INDEX "track_createdAt_idx" ON "track"("createdAt");

-- CreateIndex
CREATE INDEX "job_status_runAt_idx" ON "job"("status", "runAt");
