/**
 * รันไฟล์นี้เพื่อแก้ค่า DEFAULT ที่ถูก hardcode ไว้ใน DB column
 * cd backend
 * npx ts-node prisma/fix-defaults.ts
 */
import { PrismaClient } from "@prisma/client";
const prisma = new PrismaClient();

async function main() {
  console.log("🔧 Step 1: ลบ DEFAULT hardcode ออกจาก column...");
  await prisma.$executeRawUnsafe(`ALTER TABLE "OTRateConfig" ALTER COLUMN "holidayOTRate"  DROP DEFAULT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "OTRateConfig" ALTER COLUMN "allowanceNight" DROP DEFAULT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "OTRateConfig" ALTER COLUMN "allowanceCar3"  DROP DEFAULT`);
  await prisma.$executeRawUnsafe(`ALTER TABLE "OTRateConfig" ALTER COLUMN "allowanceCar6"  DROP DEFAULT`);
  console.log("✅ DROP DEFAULT สำเร็จ\n");

  console.log("📋 ข้อมูล OTRateConfig ปัจจุบัน:");
  const configs = await prisma.oTRateConfig.findMany({ orderBy: { createdAt: "asc" } });
  
  if (configs.length === 0) {
    console.log("  ⚠️  ไม่มี record — กำลังสร้างค่าเริ่มต้น...");
    await prisma.oTRateConfig.create({
      data: {
        label: "ค่าเริ่มต้น",
        isActive: true,
        weekdayRate: 1.5,
        weekendRate: 1.0,
        weekendOTRate: 3.0,
        holidayRate: 3.0,
        holidayOTRate: 3.0,
        allowanceNight: 200,
        allowanceCar3: 200,
        allowanceCar6: 400,
      },
    });
    console.log("  ✅ สร้าง record เริ่มต้นแล้ว");
  } else {
    configs.forEach(c => {
      console.log(`  [${c.isActive ? "ACTIVE" : "      "}] ${c.label}`);
      console.log(`    weekdayRate=${c.weekdayRate}  weekendRate=${c.weekendRate}  weekendOTRate=${c.weekendOTRate}`);
      console.log(`    holidayRate=${c.holidayRate}  holidayOTRate=${c.holidayOTRate}`);
      console.log(`    allowanceNight=${c.allowanceNight}  allowanceCar3=${c.allowanceCar3}  allowanceCar6=${c.allowanceCar6}`);
    });
  }

  console.log("\n✅ เสร็จสิ้น — ตอนนี้ค่าทั้งหมดถูกควบคุมผ่าน Settings เท่านั้น");
}

main()
  .catch(console.error)
  .finally(() => prisma.$disconnect());
