import { Request, Response, NextFunction } from "express";
import { Role } from "@prisma/client";
import { hasRole } from "../types/roles";
import { errorResponse } from "../utils/response";

type PermissionKey =
  | "view_employee" | "edit_employee" | "add_employee" | "delete_employee" | "manage_permission"
  | "request_ot_self" | "approve_ot_team" | "approve_ot_all"
  | "request_leave_self" | "approve_leave_team" | "approve_leave_all"
  | "view_report_self" | "view_report_team" | "view_report_all" | "export_report"
  | "manage_department" | "manage_holiday" | "manage_ot_policy" | "manage_system";

const checkPermission = (req: Request, key: PermissionKey): boolean => {
  const user = req.user as any;
  if (!user) return false;
  if (user.role === "SUPER_ADMIN") return true;
  const perms = user.permissions;
  if (perms && typeof perms === "object") return !!perms[key];
  return false;
};

export const requireRole = (...roles: Role[]) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return errorResponse(res, "Unauthorized", 401);
    const allowed = roles.some((role) => hasRole(req.user!.role, role));
    if (!allowed) return errorResponse(res, "Forbidden: insufficient permissions", 403);
    return next();
  };
};

export const requirePermission = (key: PermissionKey, fallbackRole?: Role) => {
  return (req: Request, res: Response, next: NextFunction) => {
    if (!req.user) return errorResponse(res, "Unauthorized", 401);
    if (req.user.role === "SUPER_ADMIN") return next();
    if (checkPermission(req, key)) return next();
    if (fallbackRole && hasRole(req.user.role, fallbackRole)) return next();
    return errorResponse(res, "Forbidden: insufficient permissions", 403);
  };
};

export const adminOnly        = requireRole(Role.SUPER_ADMIN);
export const hrAndAbove       = requireRole(Role.HR_ADMIN);
export const managerAndAbove  = requireRole(Role.MANAGER);

export const canViewEmployee    = requirePermission("view_employee",     Role.HR_ADMIN);
export const canEditEmployee    = requirePermission("edit_employee",     Role.HR_ADMIN);
export const canAddEmployee     = requirePermission("add_employee",      Role.HR_ADMIN);
export const canDeleteEmployee  = requirePermission("delete_employee",   Role.SUPER_ADMIN);
export const canManagePermission= requirePermission("manage_permission", Role.SUPER_ADMIN);
export const canApproveOTTeam   = requirePermission("approve_ot_team",   Role.MANAGER);
export const canApproveOTAll    = requirePermission("approve_ot_all",    Role.HR_ADMIN);
export const canApproveLeamTeam = requirePermission("approve_leave_team",Role.MANAGER);
export const canManageHoliday   = requirePermission("manage_holiday",    Role.SUPER_ADMIN);
export const canManageOTPolicy  = requirePermission("manage_ot_policy",  Role.SUPER_ADMIN);
export const canManageSystem    = requirePermission("manage_system",     Role.SUPER_ADMIN);