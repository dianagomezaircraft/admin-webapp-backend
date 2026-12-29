-- CreateTable
CREATE TABLE "claim_message_reads" (
    "id" TEXT NOT NULL,
    "message_id" TEXT NOT NULL,
    "user_id" TEXT NOT NULL,
    "read_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "claim_message_reads_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "claim_message_reads_message_id_user_id_key" ON "claim_message_reads"("message_id", "user_id");
CREATE INDEX "claim_message_reads_user_id_idx" ON "claim_message_reads"("user_id");

-- AddForeignKey
ALTER TABLE "claim_message_reads" ADD CONSTRAINT "claim_message_reads_message_id_fkey" FOREIGN KEY ("message_id") REFERENCES "claim_messages"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "claim_message_reads" ADD CONSTRAINT "claim_message_reads_user_id_fkey" FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
