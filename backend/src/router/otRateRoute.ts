import { Router } from "express";
import { authenticate } from "../middleware/authMiddleware";
import { canManageOTPolicy } from "../middleware/roleGuard";
import { getOTRates, getActiveOTRate, createOTRate, updateOTRate, deleteOTRate, activateOTRate } from "../controller/otRateController";

const router = Router();
router.use(authenticate);
router.get("/",               getOTRates);
router.get("/active",         getActiveOTRate);
router.post("/",              canManageOTPolicy, createOTRate);
router.patch("/:id",          canManageOTPolicy, updateOTRate);
router.patch("/:id/activate", canManageOTPolicy, activateOTRate);
router.delete("/:id",         canManageOTPolicy, deleteOTRate);
export default router;