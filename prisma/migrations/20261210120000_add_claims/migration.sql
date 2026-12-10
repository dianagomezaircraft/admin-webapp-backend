-- CreateEnum
CREATE TYPE "ClaimType" AS ENUM ('INCIDENT', 'MAJOR_LOSS', 'INJURIES', 'LIABILITY');

-- CreateEnum
CREATE TYPE "ClaimStatus" AS ENUM ('OPEN', 'IN_REVIEW', 'AWAITING_YOU', 'SETTLED', 'CLOSED');

-- CreateTable
CREATE TABLE "claims" (
    "id" TEXT NOT NULL,
    "number" TEXT NOT NULL,
    "type" "ClaimType" NOT NULL,
    "status" "ClaimStatus" NOT NULL DEFAULT 'OPEN',
    "airline_id" TEXT NOT NULL,
    "reporter_id" TEXT NOT NULL,
    "idempotency_key" TEXT,
    "full_name" TEXT NOT NULL,
    "airline_label" TEXT NOT NULL,
    "reporter_email" TEXT NOT NULL,
    "reporter_phone" TEXT NOT NULL,
    "incident_date" DATE NOT NULL,
    "incident_time" TEXT NOT NULL,
    "location" TEXT NOT NULL,
    "policy_number" TEXT,
    "category" TEXT,
    "registration" TEXT,
    "aircraft_type" TEXT,
    "flight_number" TEXT,
    "flight_phase" TEXT,
    "aircraft_status" TEXT,
    "description" TEXT,
    "estimated_amount" TEXT,
    "damage_occurred" BOOLEAN,
    "damage_description" TEXT,
    "injuries_occurred" BOOLEAN,
    "injuries_text" TEXT,
    "third_party_involved" BOOLEAN,
    "third_party_name" TEXT,
    "third_party_type" TEXT,
    "third_party_contact" TEXT,
    "their_insurer" TEXT,
    "authorities_notified" BOOLEAN,
    "authority_ref" TEXT,
    "injured_name" TEXT,
    "injured_role" TEXT,
    "number_injured" TEXT,
    "severity" TEXT,
    "medical_attention" BOOLEAN,
    "hospital" TEXT,
    "witnesses" TEXT,
    "claim_damage" TEXT,
    "amount_claimed" TEXT,
    "written_claim" BOOLEAN,
    "legal_action" BOOLEAN,
    "lawyer" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claims_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_attachments" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "size_label" TEXT,
    "mime_type" TEXT,
    "url" TEXT,
    "is_photo" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_attachments_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_events" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "status" "ClaimStatus",
    "title" TEXT NOT NULL,
    "note" TEXT,
    "internal" BOOLEAN NOT NULL DEFAULT false,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_events_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "claim_sequences" (
    "year" INTEGER NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "claim_sequences_pkey" PRIMARY KEY ("year")
);

-- CreateIndex
CREATE UNIQUE INDEX "claims_number_key" ON "claims"("number");

-- CreateIndex
CREATE UNIQUE INDEX "claims_idempotency_key_key" ON "claims"("idempotency_key");

-- CreateIndex
CREATE INDEX "claims_airline_id_idx" ON "claims"("airline_id");

-- CreateIndex
CREATE INDEX "claims_reporter_id_idx" ON "claims"("reporter_id");

-- CreateIndex
CREATE INDEX "claims_status_idx" ON "claims"("status");

-- CreateIndex
CREATE INDEX "claims_type_idx" ON "claims"("type");

-- CreateIndex
CREATE INDEX "claims_created_at_idx" ON "claims"("created_at");

-- CreateIndex
CREATE INDEX "claim_attachments_claim_id_idx" ON "claim_attachments"("claim_id");

-- CreateIndex
CREATE INDEX "claim_events_claim_id_idx" ON "claim_events"("claim_id");

-- CreateIndex
CREATE INDEX "claim_events_created_at_idx" ON "claim_events"("created_at");

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_airline_id_fkey" FOREIGN KEY ("airline_id") REFERENCES "airlines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_reporter_id_fkey" FOREIGN KEY ("reporter_id") REFERENCES "users"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_attachments" ADD CONSTRAINT "claim_attachments_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_events" ADD CONSTRAINT "claim_events_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "claim_events" ADD CONSTRAINT "claim_events_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;
