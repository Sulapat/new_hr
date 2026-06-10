-- AlterTable: add granular permissions JSON column to User
ALTER TABLE "User" ADD COLUMN "permissions" JSONB;
