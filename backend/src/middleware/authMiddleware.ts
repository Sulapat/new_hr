import { Request, Response, NextFunction } from "express";
import { PrismaClient } from "@prisma/client";
import { verifyToken } from "../utils/jwt";
import { errorResponse } from "../utils/response";

const prisma = new PrismaClient();

export const authenticate = async (req: Request, res: Response, next: NextFunction) => {
  const authHeader = req.headers.authorization;
  if (!authHeader?.startsWith("Bearer ")) {
    return errorResponse(res, "Unauthorized", 401);
  }
  const token = authHeader.split(" ")[1];
  try {
    const payload = verifyToken(token);
    const user = await prisma.user.findUnique({
      where: { id: payload.id },
      select: { id: true, email: true, role: true, permissions: true },
    });
    if (!user) return errorResponse(res, "User not found", 401);
    req.user = {
      id:          user.id,
      email:       user.email,
      role:        user.role,
      permissions: user.permissions ?? {},
    } as any;
    return next();
  } catch {
    return errorResponse(res, "Invalid or expired token", 401);
  }
};