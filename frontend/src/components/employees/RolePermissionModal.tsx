import { useState } from "react";
import {
  X, Shield, ChevronDown, AlertTriangle, Save,
  Users, Clock, BarChart2, Settings, Check,
} from "lucide-react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { userApi } from "@/api/userApi";
import { authApi } from "@/api/authApi";
import { useAuthStore } from "@/store/authStore";
import {
  PERMISSION_SECTIONS,
  ROLE_PERMISSION_PRESETS,
  PermissionKey,
  PermissionMap,
} from "@/types/permissions";

type Role = "SUPER_ADMIN" | "HR_ADMIN" | "MANAGER" | "EMPLOYEE";

interface Props {
  user: any;
  onClose: () => void;
}

const SECTION_ICONS: Record<string, React.ElementType> = {
  users: Users,
  clock: Clock,
  "chart-bar": BarChart2,
  settings: Settings,
};

const PRESETS = [
  { key: "EMPLOYEE",    label: "พนักงาน",     color: "bg-gray-600" },
  { key: "MANAGER",     label: "Manager",     color: "bg-indigo-600" },
  { key: "HR_ADMIN",    label: "HR Admin",    color: "bg-blue-600" },
  { key: "SUPER_ADMIN", label: "Super Admin", color: "bg-purple-600" },
];

const UserAvatar = ({ user }: { user: any }) => {
  const initials = `${user.firstName?.[0] ?? ""}${user.lastName?.[0] ?? ""}`.toUpperCase();
  return (
    <div className="w-11 h-11 rounded-xl overflow-hidden bg-gradient-to-br from-blue-400 to-indigo-500 flex items-center justify-center flex-shrink-0">
      {user.avatar ? (
        <img
          src={`${import.meta.env.VITE_API_URL || "http://localhost:3001"}${user.avatar}`}
          alt="" className="w-full h-full object-cover"
        />
      ) : (
        <span className="text-white font-bold text-sm">{initials}</span>
      )}
    </div>
  );
};

const Toggle = ({
  checked, onChange, disabled,
}: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean }) => (
  <button
    type="button"
    role="switch"
    aria-checked={checked}
    disabled={disabled}
    onClick={() => !disabled && onChange(!checked)}
    style={{
      position: "relative",
      display: "inline-flex",
      alignItems: "center",
      width: "44px",
      height: "24px",
      borderRadius: "9999px",
      border: "none",
      cursor: disabled ? "not-allowed" : "pointer",
      opacity: disabled ? 0.4 : 1,
      backgroundColor: checked ? "#4f46e5" : "#d1d5db",
      transition: "background-color 200ms ease",
      flexShrink: 0,
      padding: 0,
    }}
  >
    <span
      style={{
        position: "absolute",
        top: "3px",
        left: "3px",
        width: "18px",
        height: "18px",
        borderRadius: "50%",
        backgroundColor: "white",
        boxShadow: "0 1px 3px rgba(0,0,0,0.2)",
        transform: checked ? "translateX(20px)" : "translateX(0px)",
        transition: "transform 200ms ease",
      }}
    />
  </button>
);

export default function RolePermissionModal({ user, onClose }: Props) {
  const qc = useQueryClient();
  const { user: currentUser, setAuth, token } = useAuthStore();

  const initPerms = (): PermissionMap => {
    if (user.permissions && typeof user.permissions === "object") {
      return user.permissions as PermissionMap;
    }
    const keys = ROLE_PERMISSION_PRESETS[user.role as Role] ?? [];
    const map: PermissionMap = {};
    keys.forEach((k) => { map[k] = true; });
    return map;
  };

  const [perms, setPerms] = useState<PermissionMap>(initPerms);
  const [openSections, setOpenSections] = useState<Record<string, boolean>>({ ot: true });
  const [activePreset, setActivePreset] = useState<string | null>(null);

  const isSelf = user.id === currentUser?.id;
  const myLevel = { SUPER_ADMIN: 4, HR_ADMIN: 3, MANAGER: 2, EMPLOYEE: 1 }[currentUser?.role as Role ?? "EMPLOYEE"];
  const targetLevel = { SUPER_ADMIN: 4, HR_ADMIN: 3, MANAGER: 2, EMPLOYEE: 1 }[user.role as Role ?? "EMPLOYEE"];
  const canEdit = !isSelf && myLevel >= targetLevel;

  const countActive = () => Object.values(perms).filter(Boolean).length;
  const totalPerms = PERMISSION_SECTIONS.reduce((acc, s) => acc + s.perms.length, 0);

  const togglePerm = (key: PermissionKey, val: boolean) => {
    setPerms((prev) => ({ ...prev, [key]: val }));
    setActivePreset(null);
  };

  const applyPreset = (roleKey: string) => {
    const keys = ROLE_PERMISSION_PRESETS[roleKey] ?? [];
    const map: PermissionMap = {};
    PERMISSION_SECTIONS.forEach((s) => s.perms.forEach((p) => { map[p.id] = false; }));
    keys.forEach((k) => { map[k] = true; });
    setPerms(map);
    setActivePreset(roleKey);
  };

  const toggleSection = (id: string) =>
    setOpenSections((prev) => ({ ...prev, [id]: !prev[id] }));

  const mutation = useMutation({
    mutationFn: () => userApi.update(user.id, { permissions: perms }),
    onSuccess: async () => {
      toast.success(`อัปเดตสิทธิ์ ${user.firstName} สำเร็จ`);
      qc.invalidateQueries({ queryKey: ["users"] });
      if (user.id === currentUser?.id && token) {
        try {
          const res = await authApi.getMe();
          const freshUser = res?.data ?? res;
          if (freshUser?.id) setAuth(token, freshUser);
        } catch {}
      }
      onClose();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message ?? "เกิดข้อผิดพลาด");
    },
  });

  const active = countActive();

  return (
    <div className="fixed inset-0 bg-black/60 backdrop-blur-sm flex items-center justify-center z-50 p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg flex flex-col max-h-[90vh] overflow-hidden">

        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100 flex-shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-9 h-9 bg-indigo-100 rounded-xl flex items-center justify-center">
              <Shield className="w-4 h-4 text-indigo-600" />
            </div>
            <div>
              <h2 className="text-sm font-bold text-gray-900">กำหนดสิทธิ์ผู้ใช้งาน</h2>
              <p className="text-xs text-gray-400">เปิด/ปิดสิทธิ์ย่อยได้อิสระ</p>
            </div>
          </div>
          <button onClick={onClose} className="text-gray-400 hover:text-gray-600 p-1.5 rounded-lg hover:bg-gray-100 transition">
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-6 py-3 bg-gray-50 border-b border-gray-100 flex items-center gap-3 flex-shrink-0">
          <UserAvatar user={user} />
          <div className="flex-1 min-w-0">
            <p className="font-semibold text-gray-900 text-sm truncate">
              {user.firstName} {user.lastName}
              {isSelf && <span className="ml-2 text-xs bg-blue-100 text-blue-600 px-1.5 py-0.5 rounded-md">คุณ</span>}
            </p>
            <p className="text-xs text-gray-400 truncate">{user.email} · {user.employeeId}</p>
          </div>
          <div className="flex-shrink-0 text-right">
            <div className="text-lg font-bold text-indigo-600 leading-none">{active}</div>
            <div className="text-xs text-gray-400">/ {totalPerms} สิทธิ์</div>
          </div>
        </div>

        {isSelf && (
          <div className="mx-6 mt-4 flex items-start gap-2 bg-amber-50 border border-amber-200 rounded-xl px-4 py-3 flex-shrink-0">
            <AlertTriangle className="w-4 h-4 text-amber-500 flex-shrink-0 mt-0.5" />
            <p className="text-xs text-amber-700">ไม่สามารถแก้ไขสิทธิ์ของตัวเองได้</p>
          </div>
        )}

        <div className="px-6 pt-4 pb-3 border-b border-gray-100 flex-shrink-0">
          <p className="text-xs font-semibold text-gray-400 uppercase tracking-wider mb-2.5">เทมเพลตด่วน</p>
          <div className="flex gap-2 flex-wrap">
            {PRESETS.map((p) => (
              <button
                key={p.key}
                disabled={!canEdit}
                onClick={() => applyPreset(p.key)}
                className={`px-3 py-1.5 text-xs font-medium rounded-full border transition
                  ${activePreset === p.key
                    ? `${p.color} text-white border-transparent`
                    : "bg-white border-gray-200 text-gray-600 hover:border-gray-300 hover:bg-gray-50"
                  } ${!canEdit ? "opacity-40 cursor-not-allowed" : ""}`}
              >
                {p.label}
              </button>
            ))}
            <button
              disabled={!canEdit}
              onClick={() => {
                const map: PermissionMap = {};
                PERMISSION_SECTIONS.forEach((s) => s.perms.forEach((p) => { map[p.id] = false; }));
                setPerms(map);
                setActivePreset(null);
              }}
              className={`px-3 py-1.5 text-xs font-medium rounded-full border border-gray-200 text-gray-400 hover:bg-gray-50 transition ${!canEdit ? "opacity-40 cursor-not-allowed" : ""}`}
            >
              ล้างทั้งหมด
            </button>
          </div>
        </div>

        <div className="flex-1 overflow-y-auto">
          {PERMISSION_SECTIONS.map((section) => {
            const Icon = SECTION_ICONS[section.icon] ?? Shield;
            const isOpen = !!openSections[section.id];
            const activeCount = section.perms.filter((p) => perms[p.id]).length;

            return (
              <div key={section.id} className="border-b border-gray-100 last:border-b-0">
                <button
                  onClick={() => toggleSection(section.id)}
                  className="w-full flex items-center gap-2.5 px-6 py-3 bg-gray-50 hover:bg-gray-100 transition text-left"
                >
                  <Icon className="w-4 h-4 text-gray-400 flex-shrink-0" />
                  <span className="flex-1 text-xs font-semibold text-gray-500 uppercase tracking-wider">
                    {section.title}
                  </span>
                  <span className={`text-xs font-medium px-2 py-0.5 rounded-full ${activeCount > 0 ? "bg-indigo-100 text-indigo-700" : "bg-gray-100 text-gray-400"}`}>
                    {activeCount}/{section.perms.length}
                  </span>
                  <ChevronDown className={`w-4 h-4 text-gray-400 transition-transform ${isOpen ? "rotate-180" : ""}`} />
                </button>

                {isOpen && (
                  <div>
                    {section.perms.map((perm) => {
                      const isOn = !!perms[perm.id];
                      return (
                        <div
                          key={perm.id}
                          className={`flex items-center gap-4 px-6 py-3 border-t border-gray-50 transition ${isOn && canEdit ? "bg-indigo-50/30" : ""}`}
                        >
                          <div className="flex-1 min-w-0">
                            <div className="flex items-center gap-2">
                              {isOn && <Check className="w-3 h-3 text-indigo-500 flex-shrink-0" />}
                              <p className={`text-sm font-medium truncate ${isOn ? "text-indigo-900" : "text-gray-700"}`}>
                                {perm.name}
                              </p>
                            </div>
                            <p className="text-xs text-gray-400 mt-0.5 leading-relaxed">{perm.desc}</p>
                          </div>
                          <Toggle
                            checked={isOn}
                            onChange={(v) => togglePerm(perm.id, v)}
                            disabled={!canEdit}
                          />
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        <div className="px-6 py-4 border-t border-gray-100 flex gap-3 flex-shrink-0 bg-white">
          <button
            onClick={() => mutation.mutate()}
            disabled={!canEdit || mutation.isPending}
            className={`flex-1 flex items-center justify-center gap-2 py-2.5 rounded-xl text-sm font-semibold transition
              ${!canEdit ? "bg-gray-100 text-gray-400 cursor-not-allowed" : "bg-indigo-600 hover:bg-indigo-700 text-white shadow-sm"}`}
          >
            {mutation.isPending
              ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
              : <Save className="w-4 h-4" />
            }
            {mutation.isPending ? "กำลังบันทึก..." : (
              <>
                บันทึกสิทธิ์
                <span className="bg-white/20 text-white text-xs px-2 py-0.5 rounded-full">{active} รายการ</span>
              </>
            )}
          </button>
          <button
            onClick={onClose}
            disabled={mutation.isPending}
            className="px-5 py-2.5 rounded-xl bg-gray-100 hover:bg-gray-200 text-gray-700 text-sm font-medium transition"
          >
            ยกเลิก
          </button>
        </div>
      </div>
    </div>
  );
}