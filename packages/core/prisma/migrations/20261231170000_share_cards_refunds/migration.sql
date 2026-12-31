-- AlterEnum
ALTER TYPE "ShareStatus" ADD VALUE 'REFUNDED';

-- AlterTable
ALTER TABLE "PaymentShare" ADD COLUMN     "checkoutSessionId" TEXT,
ADD COLUMN     "paymentIntentId" TEXT,
ADD COLUMN     "refundedAt" TIMESTAMP(3);

-- CreateIndex
CREATE UNIQUE INDEX "PaymentShare_checkoutSessionId_key" ON "PaymentShare"("checkoutSessionId");

