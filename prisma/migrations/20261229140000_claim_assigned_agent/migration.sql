-- DropForeignKey
ALTER TABLE "claims" DROP CONSTRAINT "claims_assigned_to_fkey";

-- AddForeignKey
ALTER TABLE "claims" ADD CONSTRAINT "claims_assigned_to_fkey" FOREIGN KEY ("assigned_to") REFERENCES "authorized_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AlterTable
ALTER TABLE "claim_events" ADD COLUMN "assigned_agent_id" TEXT;

-- AddForeignKey
ALTER TABLE "claim_events" ADD CONSTRAINT "claim_events_assigned_agent_id_fkey" FOREIGN KEY ("assigned_agent_id") REFERENCES "authorized_agents"("id") ON DELETE SET NULL ON UPDATE CASCADE;
