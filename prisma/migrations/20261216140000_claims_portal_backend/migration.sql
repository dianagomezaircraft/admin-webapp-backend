-- Readable ID sequence (ARTS-000001)
CREATE SEQUENCE IF NOT EXISTS "claim_readable_id_seq";

-- Recipients, notes, mappings, flags
CREATE TABLE "claim_types" (
    "type" "ClaimType" NOT NULL,
    "code" TEXT NOT NULL,
    "label" TEXT NOT NULL,
    "description" TEXT,
    "fields" JSONB NOT NULL,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claim_types_pkey" PRIMARY KEY ("type")
);

CREATE UNIQUE INDEX "claim_types_code_key" ON "claim_types"("code");

CREATE TABLE "claim_status_mappings" (
    "internal_status" "ClaimStatus" NOT NULL,
    "visible_code" TEXT NOT NULL,
    "visible_label" TEXT NOT NULL,
    "sort_order" INTEGER NOT NULL,

    CONSTRAINT "claim_status_mappings_pkey" PRIMARY KEY ("internal_status")
);

CREATE INDEX "claim_status_mappings_visible_code_idx" ON "claim_status_mappings"("visible_code");

ALTER TABLE "claims" ADD COLUMN "assigned_to" TEXT;
ALTER TABLE "claims" ADD COLUMN "external_refs" JSONB;

DROP INDEX IF EXISTS "claims_idempotency_key_key";
CREATE UNIQUE INDEX "claims_airline_id_idempotency_key_key" ON "claims"("airline_id", "idempotency_key");
CREATE INDEX "claims_number_idx" ON "claims"("number");

ALTER TABLE "claims" ADD CONSTRAINT "claims_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

ALTER TABLE "claim_attachments" ADD COLUMN "storage_path" TEXT;

ALTER TABLE "claim_events" ADD COLUMN "from_status" "ClaimStatus";
ALTER TABLE "claim_events" ADD COLUMN "to_status" "ClaimStatus";
UPDATE "claim_events" SET "to_status" = "status" WHERE "to_status" IS NULL AND "status" IS NOT NULL;
ALTER TABLE "claim_events" ALTER COLUMN "to_status" SET NOT NULL;
ALTER TABLE "claim_events" DROP COLUMN IF EXISTS "note";
ALTER TABLE "claim_events" DROP COLUMN IF EXISTS "internal";

CREATE TABLE "claim_internal_notes" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "event_id" TEXT,
    "body" TEXT NOT NULL,
    "created_by_id" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_internal_notes_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "claim_internal_notes_event_id_key" ON "claim_internal_notes"("event_id");
CREATE INDEX "claim_internal_notes_claim_id_idx" ON "claim_internal_notes"("claim_id");

ALTER TABLE "claim_internal_notes" ADD CONSTRAINT "claim_internal_notes_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claim_internal_notes" ADD CONSTRAINT "claim_internal_notes_created_by_id_fkey" FOREIGN KEY ("created_by_id") REFERENCES "users"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE "claim_recipients" (
    "id" TEXT NOT NULL,
    "airline_id" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "name" TEXT,
    "active" BOOLEAN NOT NULL DEFAULT true,
    "is_seed" BOOLEAN NOT NULL DEFAULT false,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claim_recipients_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "claim_recipients_airline_id_email_key" ON "claim_recipients"("airline_id", "email");
CREATE INDEX "claim_recipients_airline_id_idx" ON "claim_recipients"("airline_id");

ALTER TABLE "claim_recipients" ADD CONSTRAINT "claim_recipients_airline_id_fkey" FOREIGN KEY ("airline_id") REFERENCES "airlines"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "claim_email_deliveries" (
    "id" TEXT NOT NULL,
    "claim_id" TEXT NOT NULL,
    "recipient" TEXT NOT NULL,
    "kind" TEXT NOT NULL,
    "success" BOOLEAN NOT NULL,
    "error" TEXT,
    "attempts" INTEGER NOT NULL DEFAULT 1,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "claim_email_deliveries_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "claim_email_deliveries_claim_id_idx" ON "claim_email_deliveries"("claim_id");
CREATE INDEX "claim_email_deliveries_success_idx" ON "claim_email_deliveries"("success");

ALTER TABLE "claim_email_deliveries" ADD CONSTRAINT "claim_email_deliveries_claim_id_fkey" FOREIGN KEY ("claim_id") REFERENCES "claims"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "feature_flags" (
    "key" TEXT NOT NULL,
    "enabled" BOOLEAN NOT NULL DEFAULT false,
    "updated_at" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "feature_flags_pkey" PRIMARY KEY ("key")
);

-- Rebuild claim_sequences as singleton if it was year-based
ALTER TABLE "claim_sequences" ADD COLUMN IF NOT EXISTS "id" INTEGER;
UPDATE "claim_sequences" SET "id" = 1 WHERE "id" IS NULL;
-- Keep last_number from max year row if present
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM information_schema.columns
    WHERE table_name = 'claim_sequences' AND column_name = 'year'
  ) THEN
    DELETE FROM "claim_sequences" a
    USING "claim_sequences" b
    WHERE a.year < b.year;
    ALTER TABLE "claim_sequences" DROP CONSTRAINT IF EXISTS "claim_sequences_pkey";
    ALTER TABLE "claim_sequences" DROP COLUMN "year";
  END IF;
END $$;

ALTER TABLE "claim_sequences" ALTER COLUMN "id" SET NOT NULL;
ALTER TABLE "claim_sequences" ALTER COLUMN "id" SET DEFAULT 1;
ALTER TABLE "claim_sequences" ADD CONSTRAINT "claim_sequences_pkey" PRIMARY KEY ("id");

INSERT INTO "feature_flags" ("key", "enabled", "updated_at")
VALUES ('claims', false, CURRENT_TIMESTAMP)
ON CONFLICT ("key") DO NOTHING;

INSERT INTO "claim_status_mappings" ("internal_status", "visible_code", "visible_label", "sort_order")
VALUES
  ('OPEN', 'received', 'Recibido', 0),
  ('IN_REVIEW', 'in_review', 'En revisión', 1),
  ('AWAITING_YOU', 'in_review', 'En revisión', 1),
  ('SETTLED', 'resolved', 'Resuelto', 2),
  ('CLOSED', 'resolved', 'Resuelto', 2)
ON CONFLICT ("internal_status") DO NOTHING;
