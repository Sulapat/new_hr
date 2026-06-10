import { Request, Response } from "express";
import { PrismaClient } from "@prisma/client";
import { successResponse, errorResponse } from "../utils/response";

const prisma = new PrismaClient();

// GET /api/holidays
export const getHolidays = async (req: Request, res: Response) => {
  try {
    const { year } = req.query;
    let where: any = {};
    if (year) {
      const y = parseInt(year as string);
      where = {
        date: {
          gte: new Date(`${y}-01-01`),
          lte: new Date(`${y}-12-31`),
        },
      };
    }
    const data = await prisma.holiday.findMany({ where, orderBy: { date: "asc" } });
    return successResponse(res, data);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// POST /api/holidays
export const createHoliday = async (req: Request, res: Response) => {
  const { name, date, isRecurring } = req.body;
  try {
    const data = await prisma.holiday.create({
      data: { name, date: new Date(date), isRecurring: !!isRecurring },
    });
    return successResponse(res, data, "Holiday created", 201);
  } catch (err: any) {
    if (err?.code === "P2002") return errorResponse(res, "วันหยุดซ้ำกัน", 400);
    console.error(err);
    return errorResponse(res);
  }
};

// PATCH /api/holidays/:id
export const updateHoliday = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { name, date, isRecurring } = req.body;
  try {
    const data = await prisma.holiday.update({
      where: { id },
      data: {
        ...(name !== undefined && { name }),
        ...(date !== undefined && { date: new Date(date) }),
        ...(isRecurring !== undefined && { isRecurring: !!isRecurring }),
      },
    });
    return successResponse(res, data, "Holiday updated");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// DELETE /api/holidays/:id
export const deleteHoliday = async (req: Request, res: Response) => {
  try {
    await prisma.holiday.delete({ where: { id: req.params.id } });
    return successResponse(res, null, "Holiday deleted");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};
