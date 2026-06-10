ALTER TABLE "OTApproval" DROP CONSTRAINT "OTApproval_otRequestId_fkey";
ALTER TABLE "OTApproval" ADD CONSTRAINT "OTApproval_otRequestId_fkey"
  FOREIGN KEY ("otRequestId") REFERENCES "OTRequest"("id") ON DELETE CASCADE ON UPDATE CASCADE;
