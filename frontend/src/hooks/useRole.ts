import { useAuthStore } from "@/store/authStore";
import type { PermissionKey } from "@/types/permissions";

export const useRole = () => {
  const { user, hasRole, hasPermission } = useAuthStore();
  return {
    role: user?.role,
    isSuperAdmin: hasRole("SUPER_ADMIN"),
    isHRAdmin:    hasRole("HR_ADMIN"),
    isManager:    hasRole("MANAGER"),
    isEmployee:   user?.role === "EMPLOYEE",
    hasRole,
    can: hasPermission, // alias ให้ตรงกับที่ Settings.tsx และ EmployeeList.tsx ใช้
  };
};