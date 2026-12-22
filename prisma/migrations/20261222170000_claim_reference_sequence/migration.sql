DROP TABLE IF EXISTS "claim_sequences";

CREATE TABLE "claim_sequences" (
    "prefix" TEXT NOT NULL,
    "year" INTEGER NOT NULL,
    "last_number" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "claim_sequences_pkey" PRIMARY KEY ("prefix", "year")
);
