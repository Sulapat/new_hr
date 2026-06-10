import { NavLink } from "react-router-dom";
import {
  LayoutDashboard, Users, Clock, Calendar,
  ClipboardList, Package, BarChart2, Settings, LogOut, Building2
} from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useRole } from "@/hooks/useRole";
import type { PermissionKey } from "@/types/permissions";

// minRole = ขั้นต่ำของ role hierarchy (เหมือนเดิม)
// permission = ถ้า set จะดู granular permission แทน minRole
interface NavItem {
  to: string;
  icon: React.ElementType;
  label: string;
  minRole?: string;
  permission?: PermissionKey;
}

const navItems: NavItem[] = [
  { to: "/dashboard",  icon: LayoutDashboard, label: "ภาพรวม",      minRole: "EMPLOYEE" },
  { to: "/employees",  icon: Users,            label: "พนักงาน",      permission: "view_employee" },
  { to: "/ot",         icon: Clock,            label: "การขอโอที",    minRole: "EMPLOYEE" },
  { to: "/leave",      icon: Calendar,         label: "ใบลา",         minRole: "EMPLOYEE" },
  { to: "/timesheet",  icon: ClipboardList,    label: "บันทึกเวลา",   minRole: "EMPLOYEE" },
  { to: "/stock",      icon: Package,          label: "คลังสินค้า",   permission: "view_report_all" },
  { to: "/reports",    icon: BarChart2,        label: "รายงาน",       permission: "view_report_self" },
  { to: "/settings",   icon: Settings,         label: "ตั้งค่า",      permission: "manage_system" },
];

const roleLevel: Record<string, number> = {
  SUPER_ADMIN: 4, HR_ADMIN: 3, MANAGER: 2, EMPLOYEE: 1,
};

const ROLE_LABELS: Record<string, string> = {
  SUPER_ADMIN: "ผู้ดูแลระบบสูงสุด",
  HR_ADMIN:    "HR Admin",
  MANAGER:     "ผู้จัดการ",
  EMPLOYEE:    "พนักงาน",
};

export default function Sidebar() {
  const { logout, user } = useAuthStore();
  const { role, can } = useRole();

  const userLevel = roleLevel[role ?? "EMPLOYEE"] ?? 1;

  const filtered = navItems.filter((item) => {
    // Super Admin เห็นทุกอย่างเสมอ
    if (role === "SUPER_ADMIN") return true;

    // ถ้า item กำหนด permission ให้ดู granular permission
    if (item.permission) return can(item.permission);

    // ถ้า item กำหนด minRole ให้ดู role hierarchy
    if (item.minRole) return userLevel >= (roleLevel[item.minRole] ?? 1);

    return false;
  });

  return (
    <aside className="w-60 bg-slate-900 flex flex-col">
      {/* Logo */}
      <div className="px-5 py-5 border-b border-slate-800">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 bg-blue-600 rounded-lg flex items-center justify-center shrink-0">
            <Building2 className="w-4 h-4 text-white" />
          </div>
          <div>
            <p className="text-white font-bold text-sm leading-tight">HR System</p>
            <p className="text-slate-400 text-xs">Enterprise</p>
          </div>
        </div>
      </div>

      {/* Nav */}
      <nav className="flex-1 px-3 py-4 space-y-0.5">
        {filtered.map(({ to, icon: Icon, label }) => (
          <NavLink
            key={to}
            to={to}
            className={({ isActive }) =>
              `flex items-center gap-3 px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                isActive
                  ? "bg-blue-600 text-white"
                  : "text-slate-400 hover:bg-slate-800 hover:text-white"
              }`
            }
          >
            <Icon className="w-4 h-4 shrink-0" />
            {label}
          </NavLink>
        ))}
      </nav>

      {/* User info */}
      <div className="p-3 border-t border-slate-800">
        <div className="px-3 py-2.5 mb-1">
          <p className="text-white text-sm font-medium truncate">
            {user?.firstName} {user?.lastName}
          </p>
          <p className="text-slate-400 text-xs mt-0.5">
            {ROLE_LABELS[role ?? "EMPLOYEE"] ?? role}
          </p>
        </div>
        <button
          onClick={logout}
          className="flex items-center gap-3 px-3 py-2.5 w-full rounded-lg text-sm font-medium text-slate-400 hover:bg-slate-800 hover:text-red-400 transition-colors"
        >
          <LogOut className="w-4 h-4" />
          ออกจากระบบ
        </button>
      </div>
    </aside>
  );
}
