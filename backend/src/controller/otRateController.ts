import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { successResponse, errorResponse } from "../utils/response";

const prisma = new PrismaClient();

// GET /api/ot-rates
export const getOTRates = async (_req: Request, res: Response) => {
  try {
    const data = await prisma.oTRateConfig.findMany({ orderBy: { createdAt: "desc" } });
    return successResponse(res, data);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// GET /api/ot-rates/active
export const getActiveOTRate = async (_req: Request, res: Response) => {
  try {
    const data = await prisma.oTRateConfig.findFirst({ where: { isActive: true } });
    return successResponse(res, data);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// POST /api/ot-rates
export const createOTRate = async (req: Request, res: Response) => {
  const {
    label, isActive,
    weekdayRate, weekendRate, weekendOTRate,
    holidayRate, holidayOTRate,           // ★ ใหม่
    allowanceNight, allowanceCar3, allowanceCar6, // ★ ใหม่
  } = req.body;
  try {
    if (isActive) {
      await prisma.oTRateConfig.updateMany({ data: { isActive: false } });
    }
    const data = await prisma.oTRateConfig.create({
      data: {
        label,
        isActive: !!isActive,
        weekdayRate,
        weekendRate,
        weekendOTRate,
        holidayRate,
        holidayOTRate:  holidayOTRate  ?? holidayRate,  // fallback เป็น holidayRate เท่านั้น ไม่ hardcode
        allowanceNight: allowanceNight ?? 0,
        allowanceCar3:  allowanceCar3  ?? 0,
        allowanceCar6:  allowanceCar6  ?? 0,
      },
    });
    return successResponse(res, data, "OT Rate created", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// PATCH /api/ot-rates/:id
export const updateOTRate = async (req: Request, res: Response) => {
  const { id } = req.params;
  const {
    label, isActive,
    weekdayRate, weekendRate, weekendOTRate,
    holidayRate, holidayOTRate,           // ★ ใหม่
    allowanceNight, allowanceCar3, allowanceCar6, // ★ ใหม่
  } = req.body;
  try {
    if (isActive) {
      await prisma.oTRateConfig.updateMany({ where: { id: { not: id } }, data: { isActive: false } });
    }
    const data = await prisma.oTRateConfig.update({
      where: { id },
      data: {
        label,
        isActive: !!isActive,
        weekdayRate,
        weekendRate,
        weekendOTRate,
        holidayRate,
        holidayOTRate:  Number(holidayOTRate),
        allowanceNight: Number(allowanceNight),
        allowanceCar3:  Number(allowanceCar3),
        allowanceCar6:  Number(allowanceCar6),
      },
    });
    return successResponse(res, data, "OT Rate updated");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// DELETE /api/ot-rates/:id
export const deleteOTRate = async (req: Request, res: Response) => {
  try {
    await prisma.oTRateConfig.delete({ where: { id: req.params.id } });
    return successResponse(res, null, "OT Rate deleted");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// PATCH /api/ot-rates/:id/activate
export const activateOTRate = async (req: Request, res: Response) => {
  const { id } = req.params;
  try {
    await prisma.oTRateConfig.updateMany({ data: { isActive: false } });
    const data = await prisma.oTRateConfig.update({ where: { id }, data: { isActive: true } });
    return successResponse(res, data, "OT Rate activated");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};