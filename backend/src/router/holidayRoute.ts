import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware";
import { canManageHoliday } from "../middleware/roleGuard";
import { getHolidays, createHoliday, updateHoliday, deleteHoliday } from "../controller/holidayController";

const router = Router();
router.use(authenticate);
router.get("/",       getHolidays);
router.post("/",      canManageHoliday, createHoliday);
router.patch("/:id",  canManageHoliday, updateHoliday);
router.delete("/:id", canManageHoliday, deleteHoliday);
export default router;