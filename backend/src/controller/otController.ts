import { Request, Response } from "express";
import { PrismaClient, OTStatus, Role } from "@prisma/client";
import { successResponse, errorResponse } from "../utils/response";
import { isFullManager, isEngineerManager, roleHierarchy } from "../types/roles";

const prisma = new PrismaClient();

const otInclude = {
  user: {
    select: {
      id: true, firstName: true, lastName: true, employeeId: true,
      role: true,
      position: { select: { name: true } },
    },
  },
  otType: true,
  approval: {
    include: {
      approver: { select: { id: true, firstName: true, lastName: true } },
    },
  },
};

// ─── helper: ดึง position ของ user ที่ login ─────────────────────────────────
async function getRequesterPosition(userId: string): Promise<string | null> {
  const u = await prisma.user.findUnique({
    where: { id: userId },
    include: { position: { select: { name: true } } },
  });
  return u?.position?.name ?? null;
}

// ─── GET /api/ot ─────────────────────────────────────────────────────────────
export const getOTRequests = async (req: Request, res: Response) => {
  try {
    const { role, id: userId } = req.user!;
    const positionName = await getRequesterPosition(userId);

    let where: any = {};

    if (role === Role.EMPLOYEE) {
      // พนักงานเห็นแค่ของตัวเอง
      where = { userId };

    } else if (isFullManager(role, positionName)) {
      // SUPER_ADMIN / HR_ADMIN / ผู้จัดการจริง → เห็นทุกคน
      where = {};

    } else if (isEngineerManager(role, positionName)) {
      // วิศวะสิทธิ์ MANAGER → เห็น OT ของ EMPLOYEE ในทีม + OT ของตัวเอง
      // ใช้ OR เพื่อรวมทั้งสองเงื่อนไข
      where = {
        OR: [
          { user: { role: { in: [Role.EMPLOYEE] } } }, // OT ของลูกน้อง EMPLOYEE
          { userId },                                    // OT ของตัวเอง
        ],
      };

    } else {
      // Fallback: ไม่ match role ไหน → เห็นแค่ของตัวเอง (safe default)
      where = { userId };
    }

    const requests = await prisma.oTRequest.findMany({
      where,
      include: otInclude,
      orderBy: { createdAt: "desc" },
    });
    return successResponse(res, requests);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// ─── POST /api/ot ─────────────────────────────────────────────────────────────
export const createOTRequest = async (req: Request, res: Response) => {
  const { otTypeId, date, startTime, endTime, hours, reason, isAllowanceInstead } = req.body;
  try {
    const request = await prisma.oTRequest.create({
      data: {
        userId: req.user!.id,
        otTypeId,
        date: new Date(date),
        startTime,
        endTime,
        hours: parseFloat(hours),
        reason,
        isAllowanceInstead: !!isAllowanceInstead,
      },
      include: otInclude,
    });
    return successResponse(res, request, "OT request created", 201);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// ─── PATCH /api/ot/:id/approve ───────────────────────────────────────────────
export const approveOTRequest = async (req: Request, res: Response) => {
  const { status, note, allowanceType } = req.body;
  const { id } = req.params;

  if (!Object.values(OTStatus).includes(status))
    return errorResponse(res, "Invalid status", 400);

  try {
    const { role, id: approverId } = req.user!;
    const positionName = await getRequesterPosition(approverId);

    // ดึง OT พร้อม role ของเจ้าของ
    const otRequest = await prisma.oTRequest.findUnique({
      where: { id },
      include: { user: { include: { position: true } } },
    });

    if (!otRequest) return errorResponse(res, "OT request not found", 404);

    // ── ห้ามอนุมัติของตัวเอง ──
    if (otRequest.userId === approverId)
      return errorResponse(res, "ไม่สามารถอนุมัติ OT ของตัวเองได้", 403);

    const ownerRole = otRequest.user.role;

    if (isEngineerManager(role, positionName)) {
      // วิศวะสิทธิ์ MANAGER → อนุมัติได้เฉพาะ EMPLOYEE เท่านั้น
      if (ownerRole !== Role.EMPLOYEE)
        return errorResponse(res, "ไม่มีสิทธิ์อนุมัติ OT ของพนักงานระดับนี้ กรุณาให้ผู้จัดการอนุมัติ", 403);

    } else if (!isFullManager(role, positionName)) {
      // EMPLOYEE ธรรมดา → ห้ามอนุมัติ
      return errorResponse(res, "Forbidden: insufficient permissions", 403);
    }
    // isFullManager → อนุมัติได้ทุกคน (ยกเว้นตัวเองที่ตรวจไปแล้ว)

    const [updated] = await prisma.$transaction([
      prisma.oTRequest.update({
        where: { id },
        data: {
          status,
          // บันทึก allowanceType ถ้า approve และ OT นี้เป็นเบี้ยเลี้ยง
          ...(status === OTStatus.APPROVED && allowanceType ? { allowanceType } : {}),
        },
      }),
      prisma.oTApproval.upsert({
        where: { otRequestId: id },
        create: { otRequestId: id, approverId, status, note },
        update: { status, note, approvedAt: new Date() },
      }),
    ]);

    return successResponse(res, updated, `OT ${status.toLowerCase()}`);
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// ─── DELETE /api/ot/:id ───────────────────────────────────────────────────────
export const deleteOTRequest = async (req: Request, res: Response) => {
  try {
    const { role, id: userId } = req.user!;
    const isSuperAdmin = role === Role.SUPER_ADMIN;

    const ot = await prisma.oTRequest.findUnique({ where: { id: req.params.id } });
    if (!ot) return errorResponse(res, "Not found", 404);

    // SUPER_ADMIN ลบได้ทุก record ไม่ว่าสถานะ หรือเจ้าของคนไหน
    if (!isSuperAdmin) {
      if (ot.userId !== userId)
        return errorResponse(res, "Forbidden", 403);
      if (ot.status !== OTStatus.PENDING)
        return errorResponse(res, "Cannot delete approved/rejected request", 400);
    }

    // ลบ OTApproval ก่อน (FK) แล้วค่อยลบ OTRequest — ใช้ interactive tx เพื่อรับประกัน order
    await prisma.$transaction(async (tx) => {
      await tx.oTApproval.deleteMany({ where: { otRequestId: req.params.id } });
      await tx.oTRequest.delete({ where: { id: req.params.id } });
    });

    return successResponse(res, null, "OT request deleted");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};

// ─── PATCH /api/ot/:id ────────────────────────────────────────────────────────
export const updateOTRequest = async (req: Request, res: Response) => {
  const { id } = req.params;
  const { otTypeId, date, startTime, endTime, hours, reason, isAllowanceInstead } = req.body;
  try {
    const ot = await prisma.oTRequest.findUnique({ where: { id } });
    if (!ot) return errorResponse(res, "Not found", 404);
    if (ot.userId !== req.user!.id) return errorResponse(res, "Forbidden", 403);
    if (ot.status !== OTStatus.PENDING)
      return errorResponse(res, "Cannot edit approved/rejected request", 400);

    const updated = await prisma.oTRequest.update({
      where: { id },
      data: {
        ...(otTypeId   && { otTypeId }),
        ...(date       && { date: new Date(date) }),
        ...(startTime  && { startTime }),
        ...(endTime    && { endTime }),
        ...(hours      && { hours: parseFloat(hours) }),
        ...(reason !== undefined && { reason }),
        ...(isAllowanceInstead !== undefined && { isAllowanceInstead: !!isAllowanceInstead }),
      },
      include: otInclude,
    });
    return successResponse(res, updated, "OT request updated");
  } catch (err) {
    console.error(err);
    return errorResponse(res);
  }
};