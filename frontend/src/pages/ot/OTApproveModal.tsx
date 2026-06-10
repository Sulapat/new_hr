import { X, CheckCircle, Clock, Moon, Car } from "lucide-react";
import { useState } from "react";
import { useMutation } from "@tanstack/react-query";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { otApi } from "@/api/otApi";

interface Props {
  ot: any;
  onClose: () => void;
  onSuccess: () => void;
  onReject: () => void;
}

const formatHours = (h: number) => {
  if (!h) return "0 ชม.";
  const hrs = Math.floor(h); const mins = Math.round((h - hrs) * 60);
  return mins === 0 ? `${hrs} ชม.` : `${hrs} ชม. ${mins} นาที`;
};

// ตัวเลือกประเภทเบี้ยเลี้ยง
const ALLOWANCE_OPTIONS = [
  {
    value: "NIGHT",
    label: "ค้างคืน",
    icon: Moon,
    desc: "พักค้างคืนนอกสถานที่",
    color: "border-indigo-300 bg-indigo-50 text-indigo-700",
    activeColor: "border-indigo-500 bg-indigo-100 ring-2 ring-indigo-400",
  },
  {
    value: "CAR3",
    label: "ขับรถ > 3 ชม.",
    icon: Car,
    desc: "ขับรถมากกว่า 3 ชั่วโมง",
    color: "border-amber-300 bg-amber-50 text-amber-700",
    activeColor: "border-amber-500 bg-amber-100 ring-2 ring-amber-400",
  },
  {
    value: "CAR6",
    label: "ขับรถ > 6 ชม.",
    icon: Car,
    desc: "ขับรถมากกว่า 6 ชั่วโมง",
    color: "border-orange-300 bg-orange-50 text-orange-700",
    activeColor: "border-orange-500 bg-orange-100 ring-2 ring-orange-400",
  },
];

export default function OTApproveModal({ ot, onClose, onSuccess, onReject }: Props) {
  // ถ้า isAllowanceInstead และมี allowanceType เดิมให้เลือกไว้ก่อน
  const [allowanceType, setAllowanceType] = useState<string>(ot.allowanceType || "");

  const isAllowance = !!ot.isAllowanceInstead;
  // ต้องเลือกประเภทก่อนจึงจะ submit ได้ (เฉพาะกรณีเบี้ยเลี้ยง)
  const canApprove = !isAllowance || allowanceType !== "";

  const mutation = useMutation({
    mutationFn: () => otApi.approve(ot.id, "APPROVED", undefined, isAllowance ? allowanceType : undefined),
    onSuccess: () => { toast.success("อนุมัติ OT สำเร็จ"); onSuccess(); },
    onError: () => toast.error("เกิดข้อผิดพลาด"),
  });

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm"
      onClick={onClose}
    >
      <div className="bg-white rounded-2xl shadow-2xl w-full max-w-md mx-4" onClick={(e) => e.stopPropagation()}>
        {/* Header */}
        <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
          <div className="flex items-center gap-3">
            <div className="p-2 bg-green-50 rounded-lg">
              <CheckCircle className="w-5 h-5 text-green-600" />
            </div>
            <h2 className="font-semibold text-gray-800">พิจารณาอนุมัติ OT</h2>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg hover:bg-gray-100 transition">
            <X className="w-4 h-4 text-gray-400" />
          </button>
        </div>

        {/* Body */}
        <div className="p-6 space-y-4">
          <div className="grid grid-cols-2 gap-3 text-sm">
            <div>
              <p className="text-gray-400">พนักงาน</p>
              <p className="font-semibold text-gray-800">{ot.user?.firstName} {ot.user?.lastName}</p>
            </div>
            <div>
              <p className="text-gray-400">วันที่ทำ OT</p>
              <p className="font-semibold text-gray-800">
                {ot.date ? format(new Date(ot.date), "dd/MM/yyyy", { locale: th }) : "-"}
              </p>
            </div>
            <div>
              <p className="text-gray-400">เวลา</p>
              <p className="font-semibold text-gray-800">{ot.startTime} – {ot.endTime}</p>
            </div>
            <div>
              <p className="text-gray-400">ชั่วโมง</p>
              <p className="font-semibold text-blue-700">{formatHours(ot.hours)}</p>
            </div>
          </div>

          <div className="text-sm">
            <p className="text-gray-400">รายละเอียดงาน</p>
            <p className="text-gray-700 mt-1 bg-gray-50 rounded-lg p-3">{ot.reason || "-"}</p>
          </div>

          {/* ── ส่วนเลือกประเภทเบี้ยเลี้ยง (แสดงเฉพาะ isAllowanceInstead) ── */}
          {isAllowance ? (
            <div className="space-y-2">
              <div className="flex items-center gap-2">
                <span className="text-sm font-semibold text-gray-700">ประเภทเบี้ยเลี้ยง</span>
                <span className="text-xs bg-amber-100 text-amber-700 px-2 py-0.5 rounded-full font-medium">
                  กรุณาเลือก
                </span>
              </div>
              <div className="grid grid-cols-3 gap-2">
                {ALLOWANCE_OPTIONS.map((opt) => {
                  const Icon = opt.icon;
                  const isSelected = allowanceType === opt.value;
                  return (
                    <button
                      key={opt.value}
                      type="button"
                      onClick={() => setAllowanceType(opt.value)}
                      className={`flex flex-col items-center gap-1.5 p-3 rounded-xl border-2 transition text-center
                        ${isSelected ? opt.activeColor : opt.color} hover:opacity-90`}
                    >
                      <Icon className="w-5 h-5" />
                      <span className="text-xs font-semibold leading-tight">{opt.label}</span>
                      <span className="text-[10px] opacity-70 leading-tight">{opt.desc}</span>
                    </button>
                  );
                })}
              </div>
              {!allowanceType && (
                <p className="text-xs text-red-500 mt-1">⚠️ กรุณาเลือกประเภทเบี้ยเลี้ยงก่อนอนุมัติ</p>
              )}
            </div>
          ) : (
            /* Final approved hours box (OT ปกติ) */
            <div className="bg-green-50 border border-green-200 rounded-xl p-4 flex items-center justify-between">
              <div className="flex items-center gap-2 text-green-700">
                <Clock className="w-4 h-4" />
                <span className="text-sm font-medium">ชั่วโมงที่อนุมัติ</span>
              </div>
              <span className="text-2xl font-bold text-green-800">{formatHours(ot.hours)}</span>
            </div>
          )}
        </div>

        {/* Footer */}
        <div className="flex gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50">
          <button onClick={onReject}
            className="flex-1 py-2 rounded-lg border border-red-200 text-red-500 text-sm font-medium hover:bg-red-50 transition">
            ปฏิเสธ
          </button>
          <button
            onClick={() => mutation.mutate()}
            disabled={mutation.isPending || !canApprove}
            title={!canApprove ? "กรุณาเลือกประเภทเบี้ยเลี้ยงก่อน" : undefined}
            className="flex-1 py-2 rounded-lg bg-green-600 text-white text-sm font-medium hover:bg-green-700 transition disabled:opacity-40 disabled:cursor-not-allowed">
            {mutation.isPending ? "กำลังบันทึก..." : "อนุมัติ OT"}
          </button>
        </div>
      </div>
    </div>
  );
}