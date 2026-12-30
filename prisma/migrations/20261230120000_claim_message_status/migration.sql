-- CreateEnum
CREATE TYPE "ClaimMessageStatus" AS ENUM ('SENDING', 'SENT', 'DELIVERED', 'FAILED');

-- AlterTable
ALTER TABLE "claim_messages" ADD COLUMN "status" "ClaimMessageStatus" NOT NULL DEFAULT 'DELIVERED';
