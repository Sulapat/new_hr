// ─── Granular Permission Keys ─────────────────────────────────────────────────
export type PermissionKey =
  // จัดการพนักงาน
  | "view_employee"
  | "edit_employee"
  | "add_employee"
  | "delete_employee"
  | "manage_permission"
  // OT & การลา
  | "request_ot_self"
  | "approve_ot_team"
  | "approve_ot_all"
  | "request_leave_self"
  | "approve_leave_team"
  | "approve_leave_all"
  // รายงาน
  | "view_report_self"
  | "view_report_team"
  | "view_report_all"
  | "export_report"
  // ตั้งค่าระบบ
  | "manage_department"
  | "manage_holiday"
  | "manage_ot_policy"
  | "manage_system";

export type PermissionMap = Partial<Record<PermissionKey, boolean>>;

// ─── Permission Section definitions ──────────────────────────────────────────
export interface PermissionItem {
  id: PermissionKey;
  name: string;
  desc: string;
}

export interface PermissionSection {
  id: string;
  icon: string;
  title: string;
  perms: PermissionItem[];
}

export const PERMISSION_SECTIONS: PermissionSection[] = [
  {
    id: "manage",
    icon: "users",
    title: "จัดการพนักงาน",
    perms: [
      { id: "view_employee",     name: "ดูข้อมูลพนักงาน",          desc: "เข้าถึงโปรไฟล์และข้อมูลพนักงานทั้งหมด" },
      { id: "edit_employee",     name: "แก้ไขข้อมูลพนักงาน",       desc: "แก้ไขโปรไฟล์ ตำแหน่ง เงินเดือน" },
      { id: "add_employee",      name: "เพิ่มพนักงานใหม่",          desc: "สร้างบัญชีพนักงานและกำหนดข้อมูลเบื้องต้น" },
      { id: "delete_employee",   name: "ลบ/ปิดใช้งานพนักงาน",      desc: "ปิดการใช้งานหรือลบบัญชีพนักงาน" },
      { id: "manage_permission", name: "กำหนดสิทธิ์ผู้ใช้งาน",     desc: "ตั้งค่าสิทธิ์ให้พนักงานคนอื่น" },
    ],
  },
  {
    id: "ot",
    icon: "clock",
    title: "OT & การลา",
    perms: [
      { id: "request_ot_self",    name: "ขอ OT ตัวเอง",           desc: "ยื่นคำขอ OT ของตัวเอง" },
      { id: "approve_ot_team",    name: "อนุมัติ OT ทีม",          desc: "อนุมัติ/ปฏิเสธ OT ของสมาชิกในทีม" },
      { id: "approve_ot_all",     name: "อนุมัติ OT ทุกคน",        desc: "อนุมัติ OT ของพนักงานทุกคนในบริษัท" },
      { id: "request_leave_self", name: "ขอลา",                    desc: "ยื่นคำขอลาของตัวเอง" },
      { id: "approve_leave_team", name: "อนุมัติการลาทีม",         desc: "อนุมัติ/ปฏิเสธการลาของสมาชิกทีม" },
      { id: "approve_leave_all",  name: "อนุมัติการลาทุกคน",       desc: "อนุมัติการลาของพนักงานทุกคน" },
    ],
  },
  {
    id: "report",
    icon: "chart-bar",
    title: "รายงาน",
    perms: [
      { id: "view_report_self",  name: "ดูรายงานของตัวเอง",        desc: "เข้าถึงรายงาน OT และการลาส่วนตัว" },
      { id: "view_report_team",  name: "ดูรายงานทีม",              desc: "รายงานสรุป OT/การลาระดับทีม" },
      { id: "view_report_all",   name: "ดูรายงานทั้งบริษัท",       desc: "รายงานภาพรวมบริษัท" },
      { id: "export_report",     name: "ส่งออกรายงาน",             desc: "ดาวน์โหลดรายงานเป็น Excel / PDF" },
    ],
  },
  {
    id: "settings",
    icon: "settings",
    title: "ตั้งค่าระบบ",
    perms: [
      { id: "manage_department", name: "จัดการแผนก",               desc: "เพิ่ม/แก้ไข/ลบแผนกและโครงสร้างองค์กร" },
      { id: "manage_holiday",    name: "จัดการวันหยุด",             desc: "ตั้งค่าวันหยุดนักขัตฤกษ์และวันหยุดบริษัท" },
      { id: "manage_ot_policy",  name: "ตั้งค่านโยบาย OT",         desc: "กำหนดอัตราค่า OT และเงื่อนไข" },
      { id: "manage_system",     name: "ตั้งค่าระบบ",               desc: "การตั้งค่าขั้นสูงและการจัดการระบบ" },
    ],
  },
];

// ─── Role Presets — default permissions per role ──────────────────────────────
export const ROLE_PERMISSION_PRESETS: Record<string, PermissionKey[]> = {
  EMPLOYEE: ["request_ot_self", "request_leave_self", "view_report_self"],
  MANAGER: [
    "view_employee",
    "request_ot_self", "approve_ot_team",
    "request_leave_self", "approve_leave_team",
    "view_report_self", "view_report_team", "export_report",
  ],
  HR_ADMIN: [
    "view_employee", "edit_employee", "add_employee",
    "request_ot_self", "approve_ot_team", "approve_ot_all",
    "request_leave_self", "approve_leave_team", "approve_leave_all",
    "view_report_self", "view_report_team", "view_report_all", "export_report",
    "manage_department", "manage_holiday", "manage_ot_policy",
  ],
  SUPER_ADMIN: [
    "view_employee", "edit_employee", "add_employee", "delete_employee", "manage_permission",
    "request_ot_self", "approve_ot_team", "approve_ot_all",
    "request_leave_self", "approve_leave_team", "approve_leave_all",
    "view_report_self", "view_report_team", "view_report_all", "export_report",
    "manage_department", "manage_holiday", "manage_ot_policy", "manage_system",
  ],
};
