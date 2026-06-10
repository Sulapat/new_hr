import { useState } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Settings, DollarSign, Calendar, Plus, Trash2, Edit3,
  CheckCircle2, ChevronLeft, ChevronRight, X, Save, Zap, Lock,
} from "lucide-react";
import { useRole } from "@/hooks/useRole";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { otRateApi } from "@/api/otRateApi";
import { holidayApi } from "@/api/holidayApi";

// ─── Types ────────────────────────────────────────────────────────────────────
interface OTRate {
  id: string;
  label: string;
  isActive: boolean;
  weekdayRate: number;
  weekendRate: number;
  weekendOTRate: number;
  holidayRate: number;
  holidayOTRate: number;       // ★ วันนักขัตฤกษ์ หลัง 8 ชม.
  // allowance amounts
  allowanceNight: number;      // ค้างคืน (บาท)
  allowanceCar3: number;       // ขับรถ > 3 ชม. (บาท)
  allowanceCar6: number;       // ขับรถ > 6 ชม. (บาท)
  createdAt: string;
}

interface Holiday {
  id: string;
  name: string;
  date: string;
  isRecurring: boolean;
}

// ─── Helpers ─────────────────────────────────────────────────────────────────
const MONTH_NAMES_TH = [
  "มกราคม", "กุมภาพันธ์", "มีนาคม", "เมษายน", "พฤษภาคม", "มิถุนายน",
  "กรกฎาคม", "สิงหาคม", "กันยายน", "ตุลาคม", "พฤศจิกายน", "ธันวาคม",
];
const DAY_NAMES_TH = ["อา", "จ", "อ", "พ", "พฤ", "ศ", "ส"];

// ─── OT Rate Form Modal ───────────────────────────────────────────────────────
function OTRateModal({
  editing,
  onClose,
  onSuccess,
}: {
  editing: OTRate | null;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState({
    label:           editing?.label           ?? "",
    weekdayRate:     editing?.weekdayRate     ?? 1.5,
    weekendRate:     editing?.weekendRate     ?? 1.0,
    weekendOTRate:   editing?.weekendOTRate   ?? 3.0,
    holidayRate:     editing?.holidayRate     ?? 3.0,
    holidayOTRate:   editing?.holidayOTRate   ?? 3.0,  // ★ นักขัตฤกษ์ หลัง 8 ชม.
    allowanceNight:  editing?.allowanceNight  ?? 200,
    allowanceCar3:   editing?.allowanceCar3   ?? 200,
    allowanceCar6:   editing?.allowanceCar6   ?? 400,
    isActive:        editing?.isActive        ?? false,
  });

  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: any) =>
      editing ? otRateApi.update(editing.id, data) : otRateApi.create(data),
    onSuccess: () => {
      toast.success(editing ? "แก้ไขอัตราโอทีแล้ว" : "สร้างอัตราโอทีแล้ว");
      qc.invalidateQueries({ queryKey: ["ot-rates"] });
      onSuccess();
    },
    onError: () => toast.error("เกิดข้อผิดพลาด"),
  });

  const rateFields = [
    { key: "weekdayRate",   label: "วันธรรมดา (หลังทำครบ 8 ชม.)",         desc: "เท่า × อัตราปกติ" },
    { key: "weekendRate",   label: "วันเสาร์-อาทิตย์ (0–8 ชม.)",           desc: "เท่า × อัตราปกติ" },
    { key: "weekendOTRate", label: "วันเสาร์-อาทิตย์ (หลัง 8 ชม.)",        desc: "เท่า × อัตราปกติ" },
    { key: "holidayRate",   label: "วันนักขัตฤกษ์ (0–8 ชม.)",              desc: "เท่า × อัตราปกติ" },
    { key: "holidayOTRate", label: "วันนักขัตฤกษ์ (หลัง 8 ชม.)",          desc: "เท่า × อัตราปกติ" },
  ] as const;

  const allowanceFields = [
    { key: "allowanceNight", label: "ค้างคืน",           icon: "🌙" },
    { key: "allowanceCar3",  label: "ขับรถ > 3 ชม.",     icon: "🚗" },
    { key: "allowanceCar6",  label: "ขับรถ > 6 ชม.",     icon: "🚐" },
  ] as const;

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-lg">
        <div className="flex items-center justify-between p-6 border-b border-gray-100">
          <div>
            <h2 className="text-lg font-semibold text-gray-900">
              {editing ? "แก้ไขอัตราโอที" : "สร้างอัตราโอทีใหม่"}
            </h2>
            <p className="text-xs text-gray-400 mt-0.5">กำหนดตัวคูณอัตราค่าโอทีแต่ละประเภท</p>
          </div>
          <button onClick={onClose} className="p-2 hover:bg-gray-100 rounded-lg transition">
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </div>

        <div className="p-6 space-y-5">
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
              ชื่อชุดอัตรา
            </label>
            <input
              value={form.label}
              onChange={(e) => setForm({ ...form, label: e.target.value })}
              placeholder="เช่น ไตรมาส 1/2568"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>

          <div className="space-y-3">
            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
              อัตราตัวคูณ (เท่า)
            </p>
            <div className="grid grid-cols-1 gap-3">
              {rateFields.map(({ key, label, desc }) => (
                <div key={key} className="flex items-center justify-between gap-4 p-3 bg-gray-50 rounded-xl">
                  <div className="flex-1 min-w-0">
                    <p className="text-sm font-medium text-gray-800 truncate">{label}</p>
                    <p className="text-xs text-gray-400">{desc}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, [key]: Math.max(1, Number((form[key] - 0.5).toFixed(1))) })}
                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-600 hover:bg-gray-100 transition text-sm font-bold"
                    >−</button>
                    <span className="w-12 text-center text-sm font-semibold text-blue-700 tabular-nums">
                      {form[key]}×
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, [key]: Number((form[key] + 0.5).toFixed(1)) })}
                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-gray-200 text-gray-600 hover:bg-gray-100 transition text-sm font-bold"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── Allowance Section ── */}
          <div className="space-y-3">
            <p className="text-xs font-semibold text-gray-600 uppercase tracking-wider">
              เบี้ยเลี้ยงการเดินทาง (บาท)
            </p>
            <div className="grid grid-cols-1 gap-3">
              {allowanceFields.map(({ key, label, icon }) => (
                <div key={key} className="flex items-center justify-between gap-4 p-3 bg-orange-50 rounded-xl">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <span className="text-lg">{icon}</span>
                    <p className="text-sm font-medium text-gray-800 truncate">{label}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, [key]: Math.max(0, form[key] - 50) })}
                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-orange-200 text-gray-600 hover:bg-orange-100 transition text-sm font-bold"
                    >−</button>
                    <span className="w-16 text-center text-sm font-semibold text-orange-700 tabular-nums">
                      ฿{form[key].toLocaleString()}
                    </span>
                    <button
                      type="button"
                      onClick={() => setForm({ ...form, [key]: form[key] + 50 })}
                      className="w-7 h-7 flex items-center justify-center rounded-lg bg-white border border-orange-200 text-gray-600 hover:bg-orange-100 transition text-sm font-bold"
                    >+</button>
                  </div>
                </div>
              ))}
            </div>
          </div>

          <label className="flex items-center gap-3 p-3 border border-dashed border-blue-200 rounded-xl cursor-pointer hover:bg-blue-50 transition">
            <input
              type="checkbox"
              checked={form.isActive}
              onChange={(e) => setForm({ ...form, isActive: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            <div>
              <p className="text-sm font-medium text-gray-800">ใช้งานชุดนี้ทันที</p>
              <p className="text-xs text-gray-400">ชุดที่ใช้งานอยู่ก่อนหน้าจะถูกปิดอัตโนมัติ</p>
            </div>
          </label>
        </div>

        <div className="flex justify-end gap-2 p-6 pt-0">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition">
            ยกเลิก
          </button>
          <button
            onClick={() => mutation.mutate(form)}
            disabled={!form.label || mutation.isPending}
            className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
          >
            <Save className="w-4 h-4" />
            {mutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Holiday Modal ─────────────────────────────────────────────────────────────
function HolidayModal({
  editing,
  defaultDate,
  onClose,
  onSuccess,
}: {
  editing: Holiday | null;
  defaultDate?: string;
  onClose: () => void;
  onSuccess: () => void;
}) {
  const [form, setForm] = useState({
    name:        editing?.name        ?? "",
    date:        editing?.date ? editing.date.slice(0, 10) : (defaultDate ?? ""),
    isRecurring: editing?.isRecurring ?? false,
  });

  const qc = useQueryClient();
  const mutation = useMutation({
    mutationFn: (data: any) =>
      editing ? holidayApi.update(editing.id, data) : holidayApi.create(data),
    onSuccess: () => {
      toast.success(editing ? "แก้ไขวันหยุดแล้ว" : "เพิ่มวันหยุดแล้ว");
      qc.invalidateQueries({ queryKey: ["holidays"] });
      onSuccess();
    },
    onError: () => toast.error("เกิดข้อผิดพลาด หรือวันซ้ำกัน"),
  });

  return (
    <div className="fixed inset-0 bg-black/50 backdrop-blur-sm z-50 flex items-center justify-center p-4">
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm">
        <div className="flex items-center justify-between p-5 border-b border-gray-100">
          <h2 className="text-lg font-semibold text-gray-900">
            {editing ? "แก้ไขวันหยุด" : "เพิ่มวันหยุด"}
          </h2>
          <button onClick={onClose} className="p-1.5 hover:bg-gray-100 rounded-lg transition">
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </div>
        <div className="p-5 space-y-4">
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
              ชื่อวันหยุด
            </label>
            <input
              value={form.name}
              onChange={(e) => setForm({ ...form, name: e.target.value })}
              placeholder="เช่น วันปีใหม่"
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-gray-600 uppercase tracking-wider mb-1.5">
              วันที่
            </label>
            <input
              type="date"
              value={form.date}
              onChange={(e) => setForm({ ...form, date: e.target.value })}
              className="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500 focus:border-transparent"
            />
          </div>
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={form.isRecurring}
              onChange={(e) => setForm({ ...form, isRecurring: e.target.checked })}
              className="w-4 h-4 accent-blue-600"
            />
            <span className="text-sm text-gray-700">วันหยุดประจำปี (ทุกปี)</span>
          </label>
        </div>
        <div className="flex justify-end gap-2 p-5 pt-0">
          <button onClick={onClose} className="px-4 py-2 text-sm text-gray-600 hover:bg-gray-100 rounded-lg transition">
            ยกเลิก
          </button>
          <button
            onClick={() => mutation.mutate(form)}
            disabled={!form.name || !form.date || mutation.isPending}
            className="flex items-center gap-2 px-5 py-2 bg-blue-600 text-white text-sm font-medium rounded-lg hover:bg-blue-700 disabled:opacity-50 transition"
          >
            <Save className="w-4 h-4" />
            {mutation.isPending ? "กำลังบันทึก..." : "บันทึก"}
          </button>
        </div>
      </div>
    </div>
  );
}

// ─── Holiday Calendar ──────────────────────────────────────────────────────────
function HolidayCalendar({
  holidays,
  year,
  month,
  onDayClick,
}: {
  holidays: Holiday[];
  year: number;
  month: number;
  onDayClick: (dateStr: string, existing?: Holiday) => void;
}) {
  const firstDay = new Date(year, month, 1).getDay();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const holidayDates = new Set(
    holidays.map((h) => new Date(h.date).toISOString().slice(0, 10))
  );
  const holidayMap: Record<string, Holiday> = {};
  holidays.forEach((h) => {
    holidayMap[new Date(h.date).toISOString().slice(0, 10)] = h;
  });

  const cells: (number | null)[] = Array(firstDay).fill(null);
  for (let d = 1; d <= daysInMonth; d++) cells.push(d);
  while (cells.length % 7 !== 0) cells.push(null);

  return (
    <div>
      <div className="grid grid-cols-7 mb-1">
        {DAY_NAMES_TH.map((d, i) => (
          <div
            key={d}
            className={`text-center text-xs font-semibold py-2 ${
              i === 0 ? "text-red-500" : i === 6 ? "text-blue-500" : "text-gray-500"
            }`}
          >
            {d}
          </div>
        ))}
      </div>
      <div className="grid grid-cols-7 gap-0.5">
        {cells.map((day, i) => {
          if (!day) return <div key={`e-${i}`} />;
          const dateStr = `${year}-${String(month + 1).padStart(2, "0")}-${String(day).padStart(2, "0")}`;
          const isHoliday = holidayDates.has(dateStr);
          const hol = holidayMap[dateStr];
          const dow = new Date(year, month, day).getDay();
          const isWeekend = dow === 0 || dow === 6;
          return (
            <button
              key={day}
              onClick={() => onDayClick(dateStr, hol)}
              title={hol?.name}
              className={`
                relative aspect-square flex flex-col items-center justify-center rounded-lg text-xs font-medium transition
                ${isHoliday
                  ? "bg-red-100 text-red-700 hover:bg-red-200 ring-1 ring-red-200"
                  : isWeekend
                  ? "bg-slate-50 text-slate-500 hover:bg-blue-50"
                  : "hover:bg-blue-50 text-gray-700"
                }
              `}
            >
              <span>{day}</span>
              {isHoliday && (
                <span className="absolute bottom-0.5 left-1/2 -translate-x-1/2 w-1 h-1 rounded-full bg-red-500" />
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

// ─── Main Settings Page ───────────────────────────────────────────────────────
export default function SettingsPage() {
  const { can, isSuperAdmin } = useRole();
  const canManageOT       = can("manage_ot_policy") || isSuperAdmin;
  const canManageHoliday  = can("manage_holiday")   || isSuperAdmin;
  const canManageSystem   = can("manage_system")    || isSuperAdmin;
  const canAccessSettings = canManageOT || canManageHoliday || canManageSystem;

  const qc = useQueryClient();
  // ── Default to first tab the user actually has access to ──
  const defaultTab = canManageOT ? "ot-rate" : "holiday";
  const [activeTab, setActiveTab] = useState<"ot-rate" | "holiday">(defaultTab);

  // ── Only show tabs the user has permission for ──
  const visibleTabs = [
    canManageOT      && { key: "ot-rate" as const, icon: DollarSign, label: "อัตราค่าโอที" },
    canManageHoliday && { key: "holiday" as const, icon: Calendar,   label: "ปฏิทินวันหยุด" },
  ].filter(Boolean) as { key: "ot-rate" | "holiday"; icon: any; label: string }[];

  const [showRateModal, setShowRateModal] = useState(false);
  const [editingRate, setEditingRate]     = useState<OTRate | null>(null);

  const [calYear,  setCalYear]  = useState(new Date().getFullYear());
  const [calMonth, setCalMonth] = useState(new Date().getMonth());
  const [showHolModal, setShowHolModal] = useState(false);
  const [editingHol, setEditingHol]     = useState<Holiday | null>(null);
  const [defaultDate, setDefaultDate]   = useState("");

  const { data: ratesData } = useQuery({
    queryKey: ["ot-rates"],
    queryFn: () => otRateApi.getAll().then((r) => r.data ?? r),
  });
  const { data: holidaysData } = useQuery({
    queryKey: ["holidays", calYear],
    queryFn: () => holidayApi.getAll(calYear).then((r) => r.data ?? r),
  });

  const deleteRate = useMutation({
    mutationFn: (id: string) => otRateApi.delete(id),
    onSuccess: () => { toast.success("ลบแล้ว"); qc.invalidateQueries({ queryKey: ["ot-rates"] }); },
  });
  const activateRate = useMutation({
    mutationFn: (id: string) => otRateApi.activate(id),
    onSuccess: () => { toast.success("เปิดใช้งานแล้ว"); qc.invalidateQueries({ queryKey: ["ot-rates"] }); },
  });
  const deleteHoliday = useMutation({
    mutationFn: (id: string) => holidayApi.delete(id),
    onSuccess: () => { toast.success("ลบวันหยุดแล้ว"); qc.invalidateQueries({ queryKey: ["holidays"] }); },
  });

  const rates: OTRate[]     = ratesData    ?? [];
  const holidays: Holiday[] = holidaysData ?? [];
  const activeRate = rates.find((r) => r.isActive);

  const openNewRate  = () => { setEditingRate(null); setShowRateModal(true); };
  const openEditRate = (r: OTRate) => { setEditingRate(r); setShowRateModal(true); };

  const handleDayClick = (dateStr: string, existing?: Holiday) => {
    setEditingHol(existing ?? null);
    setDefaultDate(dateStr);
    setShowHolModal(true);
  };

  const prevMonth = () => {
    if (calMonth === 0) { setCalYear(y => y - 1); setCalMonth(11); }
    else setCalMonth(m => m - 1);
  };
  const nextMonth = () => {
    if (calMonth === 11) { setCalYear(y => y + 1); setCalMonth(0); }
    else setCalMonth(m => m + 1);
  };

  const RATE_LABELS: Record<string, string> = {
    weekdayRate:   "วันธรรมดา (หลัง 8 ชม.)",
    weekendRate:   "เสาร์-อาทิตย์ (0–8 ชม.)",
    weekendOTRate: "เสาร์-อาทิตย์ (หลัง 8 ชม.)",
    holidayRate:   "นักขัตฤกษ์ (0–8 ชม.)",
    holidayOTRate: "นักขัตฤกษ์ (หลัง 8 ชม.)",
  };

  // ── Guard ──
  if (!canAccessSettings) return (
    <div className="flex flex-col items-center justify-center h-96 gap-3 text-gray-400">
      <Lock className="w-12 h-12 opacity-30" />
      <p className="text-sm">คุณไม่มีสิทธิ์เข้าถึงหน้านี้</p>
    </div>
  );

  return (
    <div className="max-w-5xl mx-auto">
      <div className="mb-8">
        <div className="flex items-center gap-3 mb-1">
          <div className="p-2 bg-slate-900 rounded-xl">
            <Settings className="w-5 h-5 text-white" />
          </div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">ตั้งค่าระบบ</h1>
        </div>
        <p className="text-sm text-gray-500 ml-12">จัดการอัตราค่าโอทีและปฏิทินวันหยุด</p>
      </div>

      <div className="flex border-b border-gray-200 mb-6 gap-0">
        {visibleTabs.map(({ key, icon: Icon, label }) => (
          <button
            key={key}
            onClick={() => setActiveTab(key)}
            className={`flex items-center gap-2 px-5 py-3 text-sm font-medium border-b-2 transition -mb-px ${
              activeTab === key
                ? "border-blue-600 text-blue-600"
                : "border-transparent text-gray-500 hover:text-gray-700"
            }`}
          >
            <Icon className="w-4 h-4" />
            {label}
          </button>
        ))}
      </div>

      {activeTab === "ot-rate" && (
        <div className="space-y-5">
          {activeRate && (
            <div className="flex items-center justify-between p-4 bg-blue-50 border border-blue-100 rounded-xl">
              <div className="flex items-center gap-3">
                <Zap className="w-5 h-5 text-blue-600" />
                <div>
                  <p className="text-sm font-semibold text-blue-900">ชุดที่ใช้งานอยู่: {activeRate.label}</p>
                  <p className="text-xs text-blue-600 mt-0.5">
                    ธรรมดา {activeRate.weekdayRate}× · เสาร์-อาทิตย์ {activeRate.weekendRate}× · นักขัตฤกษ์ {activeRate.holidayRate}×/{activeRate.holidayOTRate ?? activeRate.holidayRate}×
                  </p>
                </div>
              </div>
            </div>
          )}

          <div className="flex items-center justify-between">
            <p className="text-sm text-gray-500">ชุดอัตราค่าโอทีทั้งหมด ({rates.length} ชุด)</p>
            {canManageOT && (
              <button
                onClick={openNewRate}
                className="flex items-center gap-2 px-4 py-2 bg-slate-900 text-white text-sm font-medium rounded-lg hover:bg-slate-800 transition"
              >
                <Plus className="w-4 h-4" /> สร้างชุดใหม่
              </button>
            )}
          </div>

          {rates.length === 0 ? (
            <div className="text-center py-16 text-gray-400">
              <DollarSign className="w-10 h-10 mx-auto mb-2 opacity-30" />
              <p className="text-sm">ยังไม่มีชุดอัตราค่าโอที</p>
            </div>
          ) : (
            <div className="grid gap-3">
              {rates.map((rate) => (
                <div
                  key={rate.id}
                  className={`bg-white rounded-xl border p-5 transition ${
                    rate.isActive ? "border-blue-200 ring-1 ring-blue-100" : "border-gray-100"
                  }`}
                >
                  <div className="flex items-start justify-between mb-4">
                    <div className="flex items-center gap-3">
                      {rate.isActive && (
                        <span className="inline-flex items-center gap-1 px-2.5 py-0.5 bg-blue-600 text-white text-xs font-semibold rounded-full">
                          <CheckCircle2 className="w-3 h-3" /> ใช้งานอยู่
                        </span>
                      )}
                      <h3 className="text-base font-semibold text-gray-900">{rate.label}</h3>
                    </div>
                    <div className="flex items-center gap-1">
                      {!rate.isActive && (
                        <button
                          onClick={() => activateRate.mutate(rate.id)}
                          className="px-3 py-1.5 text-xs font-medium text-blue-600 hover:bg-blue-50 rounded-lg border border-blue-200 transition"
                        >
                          เปิดใช้งาน
                        </button>
                      )}
                      <button
                        onClick={() => openEditRate(rate)}
                        className="p-1.5 hover:bg-gray-100 rounded-lg transition text-gray-400"
                      >
                        <Edit3 className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() => { if (confirm("ลบชุดนี้?")) deleteRate.mutate(rate.id); }}
                        className="p-1.5 hover:bg-red-50 rounded-lg transition text-gray-300 hover:text-red-400"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
                    {(["weekdayRate", "weekendRate", "weekendOTRate", "holidayRate", "holidayOTRate"] as const).map((k) => (
                      <div key={k} className="bg-gray-50 rounded-lg p-3 text-center">
                        <p className="text-xs text-gray-500 leading-tight mb-1">{RATE_LABELS[k]}</p>
                        <p className={`text-xl font-bold tabular-nums ${rate.isActive ? "text-blue-700" : "text-gray-800"}`}>
                          {(rate[k] ?? "—")}×
                        </p>
                      </div>
                    ))}
                  </div>
                  {/* Allowance row */}
                  <div className="grid grid-cols-3 gap-3 mt-3">
                    {([
                      { k: "allowanceNight", label: "🌙 ค้างคืน" },
                      { k: "allowanceCar3",  label: "🚗 รถ >3 ชม." },
                      { k: "allowanceCar6",  label: "🚐 รถ >6 ชม." },
                    ] as const).map(({ k, label }) => (
                      <div key={k} className="bg-orange-50 rounded-lg p-3 text-center">
                        <p className="text-xs text-gray-500 leading-tight mb-1">{label}</p>
                        <p className={`text-base font-bold tabular-nums ${rate.isActive ? "text-orange-600" : "text-gray-700"}`}>
                          ฿{((rate as any)[k] ?? 0).toLocaleString()}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {activeTab === "holiday" && (
        <div className="grid grid-cols-1 lg:grid-cols-5 gap-6">
          <div className="lg:col-span-3 bg-white rounded-xl border border-gray-100 p-5">
            <div className="flex items-center justify-between mb-4">
              <button onClick={prevMonth} className="p-1.5 hover:bg-gray-100 rounded-lg transition">
                <ChevronLeft className="w-4 h-4 text-gray-500" />
              </button>
              <h3 className="text-sm font-semibold text-gray-800">
                {MONTH_NAMES_TH[calMonth]} {calYear + 543}
              </h3>
              <button onClick={nextMonth} className="p-1.5 hover:bg-gray-100 rounded-lg transition">
                <ChevronRight className="w-4 h-4 text-gray-500" />
              </button>
            </div>
            <HolidayCalendar
              holidays={holidays}
              year={calYear}
              month={calMonth}
              onDayClick={handleDayClick}
            />
            <p className="text-center text-xs text-gray-400 mt-3">
              คลิกที่วันเพื่อเพิ่ม/แก้ไขวันหยุด
            </p>
          </div>

          <div className="lg:col-span-2">
            <div className="flex items-center justify-between mb-3">
              <p className="text-sm font-medium text-gray-700">
                วันหยุดปี {calYear + 543}
                <span className="ml-2 text-xs text-gray-400">({holidays.length} วัน)</span>
              </p>
              <button
                onClick={() => { setEditingHol(null); setDefaultDate(""); setShowHolModal(true); }}
                className="flex items-center gap-1 px-3 py-1.5 bg-slate-900 text-white text-xs font-medium rounded-lg hover:bg-slate-800 transition"
              >
                <Plus className="w-3.5 h-3.5" /> เพิ่มวันหยุด
              </button>
            </div>

            {holidays.length === 0 ? (
              <div className="text-center py-12 text-gray-400 bg-gray-50 rounded-xl border border-dashed border-gray-200">
                <Calendar className="w-8 h-8 mx-auto mb-2 opacity-30" />
                <p className="text-xs">ยังไม่มีวันหยุดในปีนี้</p>
              </div>
            ) : (
              <div className="space-y-2 max-h-[420px] overflow-y-auto pr-1">
                {holidays
                  .slice()
                  .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
                  .map((h) => (
                    <div
                      key={h.id}
                      className="flex items-center justify-between gap-2 p-3 bg-white rounded-xl border border-gray-100 group"
                    >
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className="w-8 text-center shrink-0 mt-0.5">
                          <p className="text-lg font-bold text-red-500 leading-none">
                            {new Date(h.date).getDate()}
                          </p>
                          <p className="text-xs text-gray-400">{MONTH_NAMES_TH[new Date(h.date).getMonth()].slice(0, 3)}</p>
                        </div>
                        <div className="min-w-0">
                          <p className="text-sm font-medium text-gray-800 truncate">{h.name}</p>
                          {h.isRecurring && (
                            <span className="text-xs text-gray-400">ทุกปี</span>
                          )}
                        </div>
                      </div>
                      <div className="flex items-center gap-1 opacity-0 group-hover:opacity-100 transition shrink-0">
                        <button
                          onClick={() => { setEditingHol(h); setDefaultDate(h.date.slice(0, 10)); setShowHolModal(true); }}
                          className="p-1 hover:bg-gray-100 rounded-lg transition text-gray-400"
                        >
                          <Edit3 className="w-3.5 h-3.5" />
                        </button>
                        <button
                          onClick={() => { if (confirm("ลบวันหยุดนี้?")) deleteHoliday.mutate(h.id); }}
                          className="p-1 hover:bg-red-50 rounded-lg transition text-gray-300 hover:text-red-400"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
              </div>
            )}
          </div>
        </div>
      )}

      {showRateModal && (
        <OTRateModal
          editing={editingRate}
          onClose={() => setShowRateModal(false)}
          onSuccess={() => setShowRateModal(false)}
        />
      )}
      {showHolModal && (
        <HolidayModal
          editing={editingHol}
          defaultDate={defaultDate}
          onClose={() => setShowHolModal(false)}
          onSuccess={() => setShowHolModal(false)}
        />
      )}
    </div>
  );
}