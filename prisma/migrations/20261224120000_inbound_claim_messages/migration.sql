-- CreateEnum
CREATE TYPE "ClaimMessageDirection" AS ENUM ('INBOUND', 'OUTBOUND');

-- AlterTable
ALTER TABLE "claim_email_deliveries" ADD COLUMN "message_id" TEXT;

-- CreateTable
CREATE TABLE "claim_messages" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "direction" "ClaimMessageDirection" NOT NULL,
    "sender_email" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "provider_email_id" TEXT NOT NULL,
    "message_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_messages_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "authorized_agents" (
    "id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "authorized_agents_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "inbound_rejected" (
    "id" TEXT NOT NULL,
    "provider_email_id" TEXT,
    "from_email" TEXT,
    "to_email" TEXT,
    "subject" TEXT,
    "reason" TEXT NOT NULL,
    "headers" JSONB,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "inbound_rejected_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "claim_messages_provider_email_id_key" ON "claim_messages"("provider_email_id");
CREATE INDEX "claim_messages_claim_id_idx" ON "claim_messages"("claim_id");
CREATE INDEX "claim_messages_created_at_idx" ON "claim_messages"("created_at");
CREATE INDEX "claim_messages_message_id_idx" ON "claim_messages"("message_id");
CREATE UNIQUE INDEX "authorized_agents_email_key" ON "authorized_agents"("email");
CREATE INDEX "authorized_agents_active_idx" ON "authorized_agents"("active");
CREATE UNIQUE INDEX "inbound_rejected_provider_email_id_key" ON "inbound_rejected"("provider_email_id");
CREATE INDEX "inbound_rejected_reason_idx" ON "inbound_rejected"("reason");
CREATE INDEX "inbound_rejected_created_at_idx" ON "inbound_rejected"("created_at");
CREATE INDEX "claim_email_deliveries_message_id_idx" ON "claim_email_deliveries"("message_id");

-- AddForeignKey
ALTER TABLE "claim_messages" ADD CONSTRAINT "claim_messages_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- Realtime (no-op if the publication does not exist)
DO $$
BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE claim_messages;
EXCEPTION
  WHEN undefined_object THEN NULL;
  WHEN duplicate_object THEN NULL;
END $$;
