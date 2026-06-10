import { useState, useEffect, useMemo } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  X, Clock, CalendarDays, Timer, ClipboardList,
  Eye, Pencil, Info, AlertCircle, ChevronRight, Gift, CheckCircle, Moon, Car,
} from "lucide-react";
import toast from "react-hot-toast";
import { otApi } from "@/api/otApi";
import { holidayApi } from "@/api/holidayApi";
import { otRateApi } from "@/api/otRateApi";

interface Props {
  editData?: any | null;
  onClose: () => void;
  onSuccess: () => void;
}

function computeNetHours(startStr: string, endStr: string): number {
  if (!startStr || !endStr || !startStr.includes(":") || !endStr.includes(":")) return 0;
  const [sH, sM] = startStr.split(":").map(Number);
  const [eH, eM] = endStr.split(":").map(Number);
  const start = new Date(2000, 0, 1, sH, sM);
  const end   = new Date(2000, 0, 1, eH, eM);
  if (end <= start) end.setDate(end.getDate() + 1);
  const rawHours = (end.getTime() - start.getTime()) / 3_600_000;
  let deduction = 0;
  if (sH <= 12 && eH >= 13) deduction += 1.0;
  if (eH > 17) {
    const startLimit = Math.max(sH, 17);
    deduction += Math.floor((eH - startLimit) / 3) * 0.5;
  }
  return Math.max(0, Math.round((rawHours - deduction) * 100) / 100);
}

function formatHours(h: number): string {
  if (!h || h <= 0) return "0 ชม.";
  const total = Math.round(h * 60);
  const hrs = Math.floor(total / 60), mins = total % 60;
  if (hrs === 0) return `${mins} นาที`;
  if (mins === 0) return `${hrs} ชม.`;
  return `${hrs} ชม. ${mins} นาที`;
}

const Label = ({ children, required }: { children: React.ReactNode; required?: boolean }) => (
  <label className="block text-xs font-semibold text-slate-500 uppercase tracking-wider mb-1.5">
    {children}{required && <span className="text-red-400 ml-0.5">*</span>}
  </label>
);

const inputCls =
  "w-full px-3 py-2.5 text-sm text-slate-800 bg-white border border-slate-200 rounded-lg " +
  "focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-400 transition-all placeholder-slate-300";
const readonlyCls =
  "w-full px-3 py-2.5 text-sm text-slate-500 bg-slate-50 border border-slate-100 rounded-lg";

export default function OTFormModal({ editData, onClose, onSuccess }: Props) {
  const qc = useQueryClient();
  const isView = !!editData && editData.status !== "PENDING";
  const isEdit = !!editData && editData.status === "PENDING";

  const [form, setForm] = useState({
    date:             editData?.date?.slice(0, 10) ?? "",
    startTime:        editData?.startTime ?? "",
    endTime:          editData?.endTime   ?? "",
    otTypeId:         editData?.otTypeId  ?? "",
    reason:           editData?.reason    ?? "",
    isAllowanceInstead: editData?.isAllowanceInstead ?? false, // ★ checkbox ใหม่
  });
  const [errors, setErrors] = useState<Record<string, string>>({});
  const hours = computeNetHours(form.startTime, form.endTime);

  const { data: typesData = [] } = useQuery<any[]>({
    queryKey: ["ot-types"],
    queryFn: () => otApi.getTypes().then((r) => r.data ?? r),
  });

  // ดึง OT rates สำหรับคำนวณเบี้ยเลี้ยง
  const { data: ratesData } = useQuery<any>({
    queryKey: ["ot-rates-active"],
    queryFn: () => otRateApi.getActive().then((r) => r.data ?? r),
    enabled: isView && editData?.status === "APPROVED" && !!editData?.isAllowanceInstead,
  });

  // ดึง holiday ของปีที่เลือก (หรือปีปัจจุบัน)
  const selectedYear = form.date ? new Date(form.date).getFullYear() : new Date().getFullYear();
  const { data: holidayData } = useQuery<any>({
    queryKey: ["holidays", selectedYear],
    queryFn: () => holidayApi.getAll(selectedYear).then((r) => r.data ?? r),
    staleTime: 5 * 60_000,
  });

  // คำนวณเบี้ยเลี้ยงจาก allowanceType และ rates
  const allowanceAmount = useMemo(() => {
    if (!editData?.isAllowanceInstead || editData?.status !== "APPROVED") return null;
    const aType = editData?.allowanceType;
    if (!aType) return null;
    const r = ratesData ?? {};
    if (aType === "NIGHT") return { amount: r.allowanceNight ?? 200, label: "ค้างคืน", icon: "moon" };
    if (aType === "CAR6")  return { amount: r.allowanceCar6  ?? 400, label: "ขับรถ > 6 ชม.", icon: "car" };
    if (aType === "CAR3")  return { amount: r.allowanceCar3  ?? 200, label: "ขับรถ > 3 ชม.", icon: "car" };
    return null;
  }, [editData, ratesData]);
  const holidaySet = useMemo(() => {
    const s = new Set<string>();
    const list: any[] = Array.isArray(holidayData) ? holidayData : (holidayData?.data ?? []);
    list.forEach((h: any) => {
      if (h.date) s.add(h.date.slice(0, 10));
    });
    return s;
  }, [holidayData]);

  useEffect(() => {
    if (!form.date || isEdit || isView || typesData.length === 0) return;
    const dateStr = form.date; // YYYY-MM-DD
    const day = new Date(dateStr).getDay();
    const isWeekend  = day === 0 || day === 6;
    const isHoliday  = holidaySet.has(dateStr);

    let target: any;
    if (isHoliday) {
      // วันนักขัตฤกษ์ — หาชื่อที่มี "นักขัตฤกษ์" หรือ "holiday" หรือ multiplier สูงสุด
      target = typesData.find((t: any) => t.name.toLowerCase().includes("นักขัตฤกษ์"))
            ?? typesData.find((t: any) => t.name.toLowerCase().includes("holiday"))
            ?? typesData.reduce((a: any, b: any) => (b.multiplier > a.multiplier ? b : a), typesData[0]);
    } else if (isWeekend) {
      target = typesData.find((t: any) =>
        t.name.toLowerCase().includes("หยุด") || t.name.toLowerCase().includes("เสาร์") || t.name.toLowerCase().includes("weekend")
      );
    } else {
      target = typesData.find((t: any) =>
        t.name.toLowerCase().includes("ธรรมดา") || Math.abs(t.multiplier - 1.5) < 0.01
      );
    }
    if (target) setForm((f) => ({ ...f, otTypeId: target.id }));
  }, [form.date, typesData, holidaySet]); // eslint-disable-line

  const mutation = useMutation({
    mutationFn: (data: any) =>
      isEdit
        ? otApi.update(editData.id, data).then((r) => r.data ?? r)
        : otApi.create(data).then((r) => r.data ?? r),
    onSuccess: () => {
      toast.success(isEdit ? "แก้ไขคำขอ OT สำเร็จ" : "ส่งคำขอ OT สำเร็จ");
      qc.invalidateQueries({ queryKey: ["ot"] });
      onSuccess();
    },
    onError: (err: any) => {
      toast.error(err?.response?.data?.message ?? "เกิดข้อผิดพลาด กรุณาลองใหม่");
    },
  });

  function validate(): boolean {
    const e: Record<string, string> = {};
    if (!form.date)          e.date      = "กรุณาเลือกวันที่";
    if (!form.startTime)     e.startTime = "กรุณาระบุเวลาเริ่มต้น";
    if (!form.endTime)       e.endTime   = "กรุณาระบุเวลาสิ้นสุด";
    if (hours <= 0)          e.endTime   = "เวลาสิ้นสุดต้องหลังเวลาเริ่มต้น";
    if (!form.reason.trim()) e.reason    = "กรุณาระบุรายละเอียดงาน";
    setErrors(e);
    return Object.keys(e).length === 0;
  }

  function handleSubmit() {
    if (!validate()) return;
    mutation.mutate({ ...form, hours });
  }

  function set(key: string, value: any) {
    setForm((f) => ({ ...f, [key]: value }));
    setErrors((e) => ({ ...e, [key]: "" }));
  }

  const headerTitle = isView ? "รายละเอียดคำขอ OT" : isEdit ? "แก้ไขคำขอ OT" : "ยื่นคำขอทำ OT";
  const headerSub   = isView ? "รายการนี้ดำเนินการแล้ว" : isEdit ? "แก้ไขข้อมูลคำขอที่รออนุมัติ" : "กรอกรายละเอียดการทำงานล่วงเวลา";
  const headerGradient = isView ? "from-slate-600 to-slate-700" : "from-blue-600 to-indigo-600";
  const HeaderIcon = isView ? Eye : isEdit ? Pencil : ClipboardList;

  const STATUS_LABEL: Record<string, { label: string; cls: string }> = {
    PENDING:  { label: "รอพิจารณา",  cls: "bg-amber-100 text-amber-700"  },
    APPROVED: { label: "อนุมัติแล้ว", cls: "bg-green-100 text-green-700" },
    REJECTED: { label: "ไม่อนุมัติ",  cls: "bg-red-100 text-red-700"    },
  };
  const statusBadge = editData ? STATUS_LABEL[editData.status] ?? STATUS_LABEL.PENDING : null;

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-sm">
      <div className="bg-white rounded-2xl shadow-2xl w-full flex flex-col overflow-hidden" style={{ maxWidth: 560, maxHeight: "92vh" }}>

        {/* Header */}
        <div className={`bg-gradient-to-r ${headerGradient} px-6 py-5 flex items-center justify-between flex-shrink-0`}>
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 bg-white/20 rounded-xl flex items-center justify-center">
              <HeaderIcon className="w-5 h-5 text-white" />
            </div>
            <div>
              <h2 className="text-white font-bold text-base leading-tight">{headerTitle}</h2>
              <p className="text-white/65 text-xs mt-0.5">{headerSub}</p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            {statusBadge && (
              <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${statusBadge.cls}`}>
                {statusBadge.label}
              </span>
            )}
            <button onClick={onClose} className="text-white/60 hover:text-white hover:bg-white/15 p-1.5 rounded-lg transition">
              <X className="w-5 h-5" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-4">

          {/* Row 1: Date + Type */}
          <div className="grid grid-cols-2 gap-4">
            <div>
              <Label required={!isView}>วันที่ทำ OT</Label>
              {isView ? (
                <div className={readonlyCls + " flex items-center gap-2"}>
                  <CalendarDays className="w-4 h-4 text-slate-400 flex-shrink-0" />
                  <span>{editData?.date?.slice(0, 10) || "—"}</span>
                </div>
              ) : (
                <div className="relative">
                  <CalendarDays className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                  <input type="date" value={form.date} onChange={(e) => set("date", e.target.value)}
                    className={`${inputCls} pl-9 ${errors.date ? "border-red-300" : ""}`} />
                </div>
              )}
              {/* Badge แสดงประเภทวัน */}
              {form.date && !isView && (
                <p className={`text-xs mt-1 font-medium flex items-center gap-1 ${
                  holidaySet.has(form.date)
                    ? "text-red-500"
                    : (new Date(form.date).getDay() === 0 || new Date(form.date).getDay() === 6)
                    ? "text-amber-500"
                    : "text-slate-400"
                }`}>
                  {holidaySet.has(form.date)
                    ? "🎌 วันหยุดนักขัตฤกษ์"
                    : (new Date(form.date).getDay() === 0 || new Date(form.date).getDay() === 6)
                    ? "📅 วันหยุดสุดสัปดาห์"
                    : "📋 วันทำงานปกติ"}
                </p>
              )}
              {errors.date && <p className="text-red-500 text-xs mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{errors.date}</p>}
            </div>

            <div>
              <Label>ประเภทวัน</Label>
              {isView ? (
                <div className={readonlyCls}>
                  {typesData.find((t: any) => t.id === editData?.otTypeId)?.name || editData?.otType?.name || "—"}
                </div>
              ) : (
                <select value={form.otTypeId} onChange={(e) => set("otTypeId", e.target.value)} className={inputCls}>
                  <option value="">— เลือกประเภท —</option>
                  {typesData.map((t: any) => (
                    <option key={t.id} value={t.id}>{t.name}</option>
                  ))}
                </select>
              )}
            </div>
          </div>

          {/* Row 2: Time */}
          <div className="grid grid-cols-2 gap-4">
            {(["startTime", "endTime"] as const).map((field) => (
              <div key={field}>
                <Label required={!isView}>{field === "startTime" ? "เวลาเริ่มต้น" : "เวลาสิ้นสุด"}</Label>
                {isView ? (
                  <div className={readonlyCls + " flex items-center gap-2"}>
                    <Clock className="w-4 h-4 text-slate-400 flex-shrink-0" />
                    <span>{editData?.[field] || "—"}</span>
                  </div>
                ) : (
                  <div className="relative">
                    <Clock className="absolute left-3 top-1/2 -translate-y-1/2 w-4 h-4 text-slate-400 pointer-events-none" />
                    <input type="time" value={form[field]} onChange={(e) => set(field, e.target.value)}
                      className={`${inputCls} pl-9 ${errors[field] ? "border-red-300" : ""}`} />
                  </div>
                )}
                {errors[field] && <p className="text-red-500 text-xs mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{errors[field]}</p>}
              </div>
            ))}
          </div>

          {/* Hours summary */}
          <div className={`border rounded-xl px-4 py-3 flex items-center justify-between transition-all ${
            isView
              ? "bg-slate-50 border-slate-200"
              : form.isAllowanceInstead
              ? "bg-orange-50 border-orange-200"
              : "bg-blue-50 border-blue-100"
          }`}>
            <div className={`flex items-center gap-2 ${
              isView ? "text-slate-500" : form.isAllowanceInstead ? "text-orange-600" : "text-blue-600"
            }`}>
              <Timer className="w-4 h-4" />
              <span className="text-sm font-medium">
                {form.isAllowanceInstead ? "เวลา (ไม่นับ OT)" : "รวมชั่วโมง OT (หักพักแล้ว)"}
              </span>
            </div>
            <span className={`text-xl font-bold ${
              isView ? "text-slate-700" : form.isAllowanceInstead ? "text-orange-700" : "text-blue-700"
            }`}>
              {formatHours(isView ? (editData?.hours ?? 0) : hours)}
            </span>
          </div>

          {!isView ? (
            <label className="flex items-start gap-3 cursor-pointer select-none group">
              <div className="relative mt-0.5 flex-shrink-0">
                <input
                  type="checkbox"
                  className="sr-only"
                  checked={form.isAllowanceInstead}
                  onChange={(e) => set("isAllowanceInstead", e.target.checked)}
                />
                <div className={`w-5 h-5 rounded border-2 flex items-center justify-center transition-all ${
                  form.isAllowanceInstead
                    ? "bg-orange-500 border-orange-500"
                    : "bg-white border-slate-300 group-hover:border-orange-400"
                }`}>
                  {form.isAllowanceInstead && (
                    <svg className="w-3 h-3 text-white" fill="none" viewBox="0 0 12 12">
                      <path d="M2 6l3 3 5-5" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round"/>
                    </svg>
                  )}
                </div>
              </div>
              <div>
                <span className={`text-sm font-semibold transition-colors ${form.isAllowanceInstead ? "text-orange-700" : "text-slate-700"}`}>
                  รับเบี้ยเลี้ยง
                </span>
              </div>
              {form.isAllowanceInstead && (
                <span className="ml-auto flex items-center gap-1 text-xs font-semibold text-orange-600 bg-orange-100 px-2 py-0.5 rounded-full flex-shrink-0">
                  <Gift className="w-3 h-3" /> เบี้ยเลี้ยง
                </span>
              )}
            </label>
          ) : (
            /* View mode: แสดงสถานะ */
            editData?.isAllowanceInstead && (
              <div className="flex items-center gap-2 bg-slate-50 border border-slate-200 rounded-xl px-4 py-3">
                <Gift className="w-4 h-4 text-slate-400 flex-shrink-0" />
                <span className="text-sm font-medium text-slate-600">รับเบี้ยเลี้ยง</span>
              </div>
            )
          )}

          {/* Reason */}
          <div>
            <Label required={!isView}>รายละเอียดงาน</Label>
            {isView ? (
              <div className={readonlyCls + " min-h-[72px] whitespace-pre-wrap"}>{editData?.reason || "—"}</div>
            ) : (
              <textarea value={form.reason} onChange={(e) => set("reason", e.target.value)}
                rows={3} placeholder="ระบุงานที่ต้องทำ OT..."
                className={`${inputCls} resize-none ${errors.reason ? "border-red-300" : ""}`} />
            )}
            {errors.reason && <p className="text-red-500 text-xs mt-1 flex items-center gap-1"><AlertCircle className="w-3 h-3" />{errors.reason}</p>}
          </div>

          {isView && editData?.status === "APPROVED" && (
            <div className="rounded-xl overflow-hidden border border-green-200">
              {/* Header */}
              <div className="bg-green-50 px-4 py-3 flex items-center gap-2 border-b border-green-200">
                <CheckCircle className="w-4 h-4 text-green-600 flex-shrink-0" />
                <span className="text-sm font-semibold text-green-700">รายละเอียดการอนุมัติ</span>
              </div>

              <div className="p-4 space-y-3 bg-white">
                {/* เบี้ยเลี้ยง */}
                {editData?.isAllowanceInstead && (
                  <div className="flex items-center justify-between">
                    <div className="flex items-center gap-2 text-slate-500 text-sm">
                      {allowanceAmount?.icon === "moon"
                        ? <Moon className="w-4 h-4 text-indigo-400" />
                        : <Car className="w-4 h-4 text-amber-400" />}
                      <span>ประเภทเบี้ยเลี้ยง</span>
                    </div>
                    {allowanceAmount ? (
                      <span className={`text-xs font-semibold px-2.5 py-1 rounded-full ${
                        allowanceAmount.icon === "moon"
                          ? "bg-indigo-100 text-indigo-700"
                          : "bg-amber-100 text-amber-700"
                      }`}>
                        {allowanceAmount.label}
                      </span>
                    ) : (
                      <span className="text-xs text-slate-400">ยังไม่ได้กำหนด</span>
                    )}
                  </div>
                )}

                {editData?.isAllowanceInstead && allowanceAmount && (
                  <div className="flex items-center justify-between bg-green-50 rounded-lg px-3 py-2.5">
                    <span className="text-sm font-medium text-green-700">เบี้ยเลี้ยงที่ได้รับ</span>
                    <span className="text-xl font-bold text-green-800">
                      ฿{allowanceAmount.amount.toLocaleString()}
                    </span>
                  </div>
                )}

                {/* OT ปกติ */}
                {!editData?.isAllowanceInstead && (
                  <div className="flex items-center justify-between bg-blue-50 rounded-lg px-3 py-2.5">
                    <div className="flex items-center gap-2 text-blue-700">
                      <Clock className="w-4 h-4" />
                      <span className="text-sm font-medium">ชั่วโมง OT ที่อนุมัติ</span>
                    </div>
                    <span className="text-xl font-bold text-blue-800">
                      {formatHours(editData?.hours ?? 0)}
                    </span>
                  </div>
                )}

                {/* หมายเหตุ */}
                {editData?.approval?.note && (
                  <div>
                    <p className="text-xs font-semibold text-slate-400 uppercase tracking-wider mb-1">หมายเหตุผู้อนุมัติ</p>
                    <p className="text-sm text-slate-700 bg-slate-50 rounded-lg px-3 py-2">{editData.approval.note}</p>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* กรณี REJECTED แสดง note */}
          {isView && editData?.status === "REJECTED" && editData?.approval?.note && (
            <div className="rounded-xl border border-red-200 overflow-hidden">
              <div className="bg-red-50 px-4 py-3 border-b border-red-200">
                <p className="text-xs font-semibold text-red-500 uppercase tracking-wider">เหตุผลที่ไม่อนุมัติ</p>
              </div>
              <div className="p-4 bg-white">
                <p className="text-sm text-slate-700">{editData.approval.note}</p>
              </div>
            </div>
          )}

        </div>

        {/* Footer */}
        {!isView && (
          <div className="flex gap-3 px-6 py-4 border-t border-slate-100 flex-shrink-0">
            <button onClick={handleSubmit} disabled={mutation.isPending}
              className="flex-1 flex items-center justify-center gap-2 bg-blue-600 hover:bg-blue-700
                         disabled:bg-blue-300 text-white font-semibold py-2.5 rounded-xl transition text-sm">
              {mutation.isPending
                ? <span className="w-4 h-4 border-2 border-white/40 border-t-white rounded-full animate-spin" />
                : <ChevronRight className="w-4 h-4" />}
              {mutation.isPending ? "กำลังบันทึก..." : isEdit ? "บันทึกการแก้ไข" : "ส่งคำขอ OT"}
            </button>
            <button onClick={onClose} disabled={mutation.isPending}
              className="flex-1 bg-slate-100 hover:bg-slate-200 disabled:opacity-50 text-slate-700 font-semibold py-2.5 rounded-xl transition text-sm">
              ยกเลิก
            </button>
          </div>
        )}
      </div>
    </div>
  );
}