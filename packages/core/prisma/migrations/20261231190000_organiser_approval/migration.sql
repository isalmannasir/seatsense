-- AlterTable
ALTER TABLE "Organisation" ADD COLUMN     "about" TEXT,
ADD COLUMN     "approvedAt" TIMESTAMP(3),
ADD COLUMN     "website" TEXT;

-- Organisers that existed before sign-up opened were set up by SeatSense, so they count as approved.
UPDATE "Organisation" SET "approvedAt" = NOW() WHERE "approvedAt" IS NULL;
