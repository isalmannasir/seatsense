-- AlterTable
ALTER TABLE "Outbox" ADD COLUMN     "error" TEXT,
ADD COLUMN     "sentAt" TIMESTAMP(3);

-- CreateIndex
CREATE INDEX "Outbox_channel_status_createdAt_idx" ON "Outbox"("channel", "status", "createdAt");
