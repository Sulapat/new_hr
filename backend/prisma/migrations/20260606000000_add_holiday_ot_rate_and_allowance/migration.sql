-- เพิ่ม column แบบ nullable ก่อน (ไม่มี DEFAULT hardcode)
ALTER TABLE "OTRateConfig"
  ADD COLUMN IF NOT EXISTS "holidayOTRate"  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "allowanceNight" DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "allowanceCar3"  DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS "allowanceCar6"  DOUBLE PRECISION;

-- backfill row เก่า
UPDATE "OTRateConfig" SET
  "holidayOTRate"  = COALESCE("holidayOTRate",  "holidayRate"),
  "allowanceNight" = COALESCE("allowanceNight", 200.0),
  "allowanceCar3"  = COALESCE("allowanceCar3",  200.0),
  "allowanceCar6"  = COALESCE("allowanceCar6",  400.0);

-- ตั้ง NOT NULL หลัง backfill
ALTER TABLE "OTRateConfig"
  ALTER COLUMN "holidayOTRate"  SET NOT NULL,
  ALTER COLUMN "allowanceNight" SET NOT NULL,
  ALTER COLUMN "allowanceCar3"  SET NOT NULL,
  ALTER COLUMN "allowanceCar6"  SET NOT NULL;
