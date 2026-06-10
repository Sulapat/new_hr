import { Role } from "@prisma/client";

export const ROLES = Role;

// Role hierarchy: SUPER_ADMIN > MANAGER > EMPLOYEE
export const roleHierarchy: Record<Role, number> = {
  SUPER_ADMIN: 4,
  HR_ADMIN:    3,
  MANAGER:     2,
  EMPLOYEE:    1,
};

export const hasRole = (userRole: Role, requiredRole: Role): boolean =>
  roleHierarchy[userRole] >= roleHierarchy[requiredRole];
 
export const isFullManager = (role: Role, positionName?: string | null): boolean => {
  if (role === Role.SUPER_ADMIN || role === Role.HR_ADMIN) return true;
  if (role !== Role.MANAGER) return false;
  if (!positionName) return false;
  const lower = positionName.toLowerCase();
  return lower.includes("ผู้จัดการ") || lower.includes("manager");
};

export const isEngineerManager = (role: Role, positionName?: string | null): boolean =>
  role === Role.MANAGER && !isFullManager(role, positionName);