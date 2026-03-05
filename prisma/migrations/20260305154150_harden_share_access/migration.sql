-- AlterTable
ALTER TABLE "Share" ADD COLUMN     "accessCount" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "failedAttempts" INTEGER NOT NULL DEFAULT 0,
ADD COLUMN     "lastAccessAt" TIMESTAMP(3),
ADD COLUMN     "lockedUntil" TIMESTAMP(3);
