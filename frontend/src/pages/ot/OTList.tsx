import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Clock, Plus, Check, X, Eye, Printer, User, ChevronDown, Trash2, AlertTriangle } from "lucide-react";
import toast from "react-hot-toast";
import { format } from "date-fns";
import { th } from "date-fns/locale";
import { otApi } from "@/api/otApi";
import { otRateApi } from "@/api/otRateApi";
import { useRole } from "@/hooks/useRole";
import { useAuthStore } from "@/store/authStore";
import OTFormModal from "./OTFormModal";
import OTApproveModal from "./OTApproveModal";
import OTRejectModal from "./OTRejectModal";
import OTPrintModal from "./OTPrintModal";

const STATUS_CONFIG: Record<string, { label: string; color: string; bg: string; dot: string }> = {
  PENDING:  { label: "รอพิจารณา",  color: "text-amber-700",   bg: "bg-amber-50 border-amber-200",   dot: "bg-amber-400"  },
  APPROVED: { label: "อนุมัติแล้ว", color: "text-emerald-700", bg: "bg-emerald-50 border-emerald-200", dot: "bg-emerald-500" },
  REJECTED: { label: "ไม่อนุมัติ",  color: "text-red-700",    bg: "bg-red-50 border-red-200",       dot: "bg-red-500"    },
};

const THAI_MONTHS = [
  "มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน",
  "กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม",
];

const formatHours = (h: number | null) => {
  if (!h) return "0 ชม.";
  const hrs = Math.floor(h); const mins = Math.round((h - hrs) * 60);
  if (hrs === 0) return `${mins} นาที`;
  if (mins === 0) return `${hrs} ชม.`;
  return `${hrs} ชม. ${mins} นาที`;
};

const formatDate = (d: string) =>
  d ? format(new Date(d), "dd MMM yyyy", { locale: th }) : "-";

/** เดือนที่มีข้อมูลใน records */
function getAvailableMonths(rows: any[]): { value: string; label: string }[] {
  const seen = new Set<string>();
  rows.forEach((r) => {
    if (r.date) {
      const d = new Date(r.date);
      seen.add(`${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`);
    }
  });
  return Array.from(seen)
    .sort((a, b) => b.localeCompare(a))
    .map((v) => {
      const [y, m] = v.split("-");
      return { value: v, label: `${THAI_MONTHS[parseInt(m) - 1]} ${parseInt(y) + 543}` };
    });
}

export default function OTListPage() {
  const queryClient = useQueryClient();
  const { isManager, isEmployee, isSuperAdmin, can } = useRole();
  const canRequestOT  = can("request_ot_self") || isEmployee;
  const canApproveOT  = can("approve_ot_team") || isManager;
  const canApproveAll = can("approve_ot_all");
  const { user: currentUser } = useAuthStore();

  const [showForm, setShowForm]       = useState(false);
  const [showApprove, setShowApprove] = useState(false);
  const [showReject, setShowReject]   = useState(false);
  const [showPrint, setShowPrint]     = useState(false);
  const [selectedOT, setSelectedOT]   = useState<any>(null);
  const [editingOT, setEditingOT]     = useState<any>(null);
  const [deleteTarget, setDeleteTarget] = useState<any>(null); // SUPER_ADMIN force-delete

  // tabs: "all" | "pending" | "mine"
  const [tab, setTab] = useState<"all" | "pending" | "mine">("all");

  // ── Filters ────────────────────────────────────────────────────────
  const [filterEmployee, setFilterEmployee] = useState<string>(""); // userId
  const [filterMonth, setFilterMonth]       = useState<string>(""); // "YYYY-MM"

  const { data, isLoading } = useQuery({
    queryKey: ["ot"],
    queryFn: () => otApi.getAll(),
    staleTime: 30_000,
  });

  const { data: rateData } = useQuery({
    queryKey: ["ot-rates", "active"],
    queryFn: () => otRateApi.getActive().then((r) => r.data ?? r),
  });

  const deleteMutation = useMutation({
    mutationFn: (id: string) => otApi.delete(id),
    onSuccess: () => {
      toast.success("ลบคำขอ OT สำเร็จ");
      setDeleteTarget(null);
      queryClient.invalidateQueries({ queryKey: ["ot"] });
    },
    onError: () => toast.error("เกิดข้อผิดพลาดในการลบ"),
  });

  // rows = ข้อมูลทั้งหมดที่ได้จาก API (backend กรองสิทธิ์มาแล้ว)
  const rows: any[] = data || [];

  // ── myRows = OT ของตัวเองเท่านั้น (ใช้สำหรับ General tab) ──────────
  // แยกออกจาก rows หลัก ไม่ยุ่งกับ tab "all" และ "pending"
  const myRows = useMemo(
    () =>
      currentUser
        ? rows.filter(
            (r) => r.user?.id === currentUser.id || r.userId === currentUser.id
          )
        : [],
    [rows, currentUser]
  );

  // ── Derived employee list for filter dropdown ─────────────────────
  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    rows.forEach((r) => {
      if (r.user?.id) {
        map.set(r.user.id, `${r.user.firstName} ${r.user.lastName}`);
      }
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [rows]);

  // ── Available months (จาก rows ทั้งหมด) ──────────────────────────
  const availableMonths = useMemo(() => getAvailableMonths(rows), [rows]);

  // ── applyFilters กรอง employee + month ───────────────────────────
  const applyFilters = (list: any[]) =>
    list
      .filter((r) => !filterEmployee || r.user?.id === filterEmployee)
      .filter((r) => {
        if (!filterMonth || !r.date) return true;
        const d = new Date(r.date);
        const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
        return key === filterMonth;
      });

  // ── Tab base rows ─────────────────────────────────────────────────
  // "all"     → rows ทั้งหมดจาก API (MANAGER เห็นทีม, EMPLOYEE เห็นแค่ตัวเอง)
  // "pending" → กรองเฉพาะ PENDING จาก rows ทั้งหมด
  // "mine"    → กรองเฉพาะ OT ของตัวเอง (General tab)
  const pendingRows  = rows.filter((r) => r.status === "PENDING");
  const approvedRows = rows.filter((r) => r.status === "APPROVED");

  const baseRows    = tab === "pending" ? pendingRows : tab === "mine" ? myRows : rows;
  const displayRows = applyFilters(baseRows);

  const totalHours = displayRows.reduce((s, r) => s + (r.hours ?? 0), 0);

  const openApprove = (row: any) => { setSelectedOT(row); setShowApprove(true); };
  const openReject  = (row: any) => { setSelectedOT(row); setShowReject(true); };
  const openEdit    = (row: any) => { setEditingOT(row);  setShowForm(true); };
  const openNew     = ()         => { setEditingOT(null); setShowForm(true); };

  // ── Records ส่งไป Print (ตาม filter เดือน) ─────────────────────────
  const printRecords = applyFilters(rows);

  return (
    <div>
      {/* ── Page Header ────────────────────────────────────────────── */}
      <div className="flex items-start justify-between mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900 tracking-tight">การขอโอที</h1>
          <p className="text-sm text-gray-500 mt-0.5">บริหารจัดการคำขอทำงานล่วงเวลา</p>
        </div>
        <div className="flex items-center gap-2">
          <button
            onClick={() => setShowPrint(true)}
            className="flex items-center gap-2 bg-white border border-gray-200 text-gray-600
                       px-4 py-2 rounded-lg hover:bg-gray-50 transition text-sm font-medium"
          >
            <Printer className="w-4 h-4" /> พิมพ์รายงาน
          </button>
          <button
            onClick={openNew}
            className="flex items-center gap-2 bg-slate-900 text-white px-4 py-2 rounded-lg
                       hover:bg-slate-800 transition text-sm font-medium"
          >
            <Plus className="w-4 h-4" /> ขอโอทีใหม่
          </button>
        </div>
      </div>

      {/* ── Summary Cards ─────────────────────────────────────────── */}
      {isManager && (
        <div className="grid grid-cols-3 gap-4 mb-6">
          {[
            { label: "คำขอทั้งหมด", value: rows.length,          sub: "รายการ", color: "text-gray-900"    },
            { label: "รออนุมัติ",   value: pendingRows.length,    sub: "รายการ", color: "text-amber-600"  },
            { label: "อนุมัติแล้ว", value: approvedRows.length,   sub: "รายการ", color: "text-emerald-600"},
          ].map((c) => (
            <div key={c.label} className="bg-white rounded-xl border border-gray-100 p-4">
              <p className="text-xs text-gray-500 font-medium mb-1">{c.label}</p>
              <p className={`text-2xl font-bold tabular-nums ${c.color}`}>{c.value}</p>
              <p className="text-xs text-gray-400 mt-0.5">{c.sub}</p>
            </div>
          ))}
        </div>
      )}

      {/* ── Filters ────────────────────────────────────────────────── */}
      <div className="flex flex-wrap items-center gap-3 mb-4">
        {/* Employee filter (Manager only) */}
        {isManager && (
          <div className="relative">
            <User className="absolute left-3 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
            <select
              value={filterEmployee}
              onChange={(e) => setFilterEmployee(e.target.value)}
              className="pl-8 pr-8 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700
                         focus:outline-none focus:ring-2 focus:ring-slate-300 appearance-none cursor-pointer"
            >
              <option value="">พนักงานทั้งหมด</option>
              {employeeOptions.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
          </div>
        )}

        {/* Month filter */}
        <div className="relative">
          <select
            value={filterMonth}
            onChange={(e) => setFilterMonth(e.target.value)}
            className="pl-3 pr-8 py-2 text-sm border border-gray-200 rounded-lg bg-white text-gray-700
                       focus:outline-none focus:ring-2 focus:ring-slate-300 appearance-none cursor-pointer"
          >
            <option value="">ทุกเดือน</option>
            {availableMonths.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-gray-400 pointer-events-none" />
        </div>

        {/* Active filter badge */}
        {(filterEmployee || filterMonth) && (
          <button
            onClick={() => { setFilterEmployee(""); setFilterMonth(""); }}
            className="flex items-center gap-1.5 text-xs text-gray-500 hover:text-gray-700
                       bg-gray-100 hover:bg-gray-200 px-3 py-2 rounded-lg transition"
          >
            <X className="w-3 h-3" /> ล้างตัวกรอง
          </button>
        )}
      </div>

      {/* ── Tabs ───────────────────────────────────────────────────── */}
      {isManager && (
        <div className="flex gap-0 mb-4 border-b border-gray-200">
          {[
            { key: "all",     label: `ทั้งหมด (${applyFilters(rows).length})` },
            { key: "pending", label: `รออนุมัติ (${applyFilters(pendingRows).length})` },
            { key: "mine",    label: `Genaral (${applyFilters(myRows).length})`, icon: true },
          ].map((t) => (
            <button
              key={t.key}
              onClick={() => setTab(t.key as any)}
              className={`px-5 py-2.5 text-sm font-medium border-b-2 -mb-px transition flex items-center gap-1.5 ${
                tab === t.key
                  ? "border-slate-900 text-slate-900"
                  : "border-transparent text-gray-500 hover:text-gray-700"
              }`}
            >
              {t.icon && <User className="w-3.5 h-3.5" />}
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* ── My OT section header (when on "mine" tab) ─────────────── */}
      {tab === "mine" && (
        <div className="mb-3 flex items-center gap-2 text-sm text-slate-600">
          <User className="w-4 h-4 text-slate-400" />
          <span>
            คำขอโอทีของ{" "}
            <span className="font-semibold text-slate-800">
              {currentUser?.firstName} {currentUser?.lastName}
            </span>
          </span>
        </div>
      )}

      {/* ── Table ─────────────────────────────────────────────────── */}
      <div className="bg-white rounded-xl border border-gray-100 overflow-hidden">
        {isLoading ? (
          <div className="p-12 text-center text-gray-400 text-sm">กำลังโหลดข้อมูล...</div>
        ) : displayRows.length === 0 ? (
          <div className="p-12 text-center text-gray-400">
            <Clock className="w-10 h-10 mx-auto mb-3 opacity-20" />
            <p className="text-sm font-medium">ไม่พบรายการโอที</p>
            <p className="text-xs mt-1 text-gray-300">
              {filterEmployee || filterMonth ? "ลองเปลี่ยนตัวกรองข้อมูล" : "ยังไม่มีการขอโอที"}
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-gray-50 border-b border-gray-100">
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider w-10">#</th>
                  {!isEmployee && (
                    <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">พนักงาน</th>
                  )}
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">วันที่</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">ประเภท</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">เวลา</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">ชั่วโมง</th>
                  <th className="px-4 py-3 text-left text-xs font-semibold text-gray-500 uppercase tracking-wider">เหตุผล</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">เบี้ยเลี้ยง</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">สถานะ</th>
                  <th className="px-4 py-3 text-center text-xs font-semibold text-gray-500 uppercase tracking-wider">ดำเนินการ</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-gray-50">
                {displayRows.map((row, i) => {
                  const st = STATUS_CONFIG[row.status] ?? STATUS_CONFIG.PENDING;
                  const isOwn = currentUser && (row.user?.id === currentUser.id || row.userId === currentUser.id);
                  const isManagerPending = (canApproveOT || isManager) && row.status === "PENDING" && !isOwn;

                  // กดที่ row: manager+PENDING → approve modal, เจ้าของ → edit modal
                  const handleRowClick = () => {
                    if (isManagerPending) openApprove(row);
                    else if (isOwn) openEdit(row);
                  };
                  const rowClickable = isManagerPending || isOwn;

                  return (
                    <tr
                      key={row.id}
                      onClick={rowClickable ? handleRowClick : undefined}
                      className={`transition-colors ${rowClickable ? "cursor-pointer hover:bg-gray-50" : ""} ${tab === "mine" || isOwn ? "bg-blue-50/20" : ""}`}
                    >
                      <td className="px-4 py-3 text-gray-400 text-xs tabular-nums">{i + 1}</td>
                      {!isEmployee && (
                        <td className="px-4 py-3">
                          <p className="text-xs text-gray-400">{row.user?.employeeId}</p>
                        </td>
                      )}
                      <td className="px-4 py-3 text-gray-700 text-sm whitespace-nowrap">
                        {formatDate(row.date)}
                      </td>
                      <td className="px-4 py-3">
                        <span className="inline-block px-2 py-0.5 bg-slate-100 text-slate-600 text-xs rounded-md font-medium">
                          {row.otType?.name ?? "-"}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center text-gray-600 text-sm whitespace-nowrap tabular-nums">
                        {row.startTime} – {row.endTime}
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className="font-semibold text-slate-800 tabular-nums text-sm">
                          {formatHours(row.hours)}
                        </span>
                      </td>
                      <td className="px-4 py-3 text-gray-500 text-sm max-w-[160px]">
                        <span className="truncate block">
                          {row.reason
                            ? row.reason.replace(/\[เบี้ยเลี้ยงการเดินทาง\]\s*/g, "").trim() || <span className="text-gray-300 italic text-xs">ไม่ระบุ</span>
                            : <span className="text-gray-300 italic text-xs">ไม่ระบุ</span>
                          }
                        </span>
                      </td>
                      <td className="px-4 py-3 text-center">
                        {row.isAllowanceInstead
                          ? <span className="inline-flex items-center gap-1 px-2 py-0.5 bg-slate-100 text-slate-600 text-xs font-semibold rounded-md">เบี้ยเลี้ยง</span>
                          : <span className="text-gray-300 text-xs">—</span>
                        }
                      </td>
                      <td className="px-4 py-3 text-center">
                        <span className={`inline-flex items-center gap-1.5 text-xs font-semibold px-2.5 py-1 rounded-full border ${st.bg} ${st.color}`}>
                          <span className={`w-1.5 h-1.5 rounded-full ${st.dot}`} />
                          {st.label}
                        </span>
                      </td>
                      <td className="px-4 py-3" onClick={(e) => e.stopPropagation()}>
                        <div className="flex items-center justify-center gap-1">
                          {/* เจ้าของ: ลบเฉพาะ PENDING */}
                          {row.status === "PENDING" && isOwn && !isSuperAdmin && (
                            <button
                              onClick={() => { if (confirm("ลบคำขอ OT นี้?")) deleteMutation.mutate(row.id); }}
                              className="p-1.5 rounded-lg bg-red-50 text-red-400 hover:bg-red-100 transition"
                              title="ลบ"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          {/* SUPER_ADMIN: ลบได้ทุก record */}
                          {isSuperAdmin && (
                            <button
                              onClick={() => setDeleteTarget(row)}
                              className="p-1.5 rounded-lg bg-red-50 text-red-500 hover:bg-red-100 transition"
                              title="ลบ (Admin)"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
              {displayRows.length > 0 && isManager && (
                <tfoot>
                  <tr className="bg-gray-50 border-t border-gray-200">
                    <td
                      colSpan={!isEmployee ? 6 : 5}
                      className="px-4 py-2.5 text-right text-xs font-semibold text-gray-500 uppercase tracking-wider"
                    >
                      รวมชั่วโมงทั้งหมด
                    </td>
                    <td className="px-4 py-2.5 text-center">
                      <span className="font-bold text-slate-900 text-sm">{formatHours(totalHours)}</span>
                    </td>
                    <td colSpan={2} />
                  </tr>
                </tfoot>
              )}
            </table>
          </div>
        )}
      </div>

      {/* ── Modals ────────────────────────────────────────────────── */}
      {showForm && (
        <OTFormModal
          editData={editingOT}
          onClose={() => setShowForm(false)}
          onSuccess={() => { setShowForm(false); queryClient.invalidateQueries({ queryKey: ["ot"] }); }}
        />
      )}
      {showApprove && selectedOT && (
        <OTApproveModal
          ot={selectedOT}
          onClose={() => setShowApprove(false)}
          onSuccess={() => { setShowApprove(false); queryClient.invalidateQueries({ queryKey: ["ot"] }); }}
          onReject={() => { setShowApprove(false); setShowReject(true); }}
        />
      )}
      {showReject && selectedOT && (
        <OTRejectModal
          ot={selectedOT}
          onClose={() => setShowReject(false)}
          onSuccess={() => { setShowReject(false); queryClient.invalidateQueries({ queryKey: ["ot"] }); }}
        />
      )}
      {showPrint && (
        <OTPrintModal
          records={printRecords}
          filterMonth={filterMonth}
          onClose={() => setShowPrint(false)}
        />
      )}

      {/* ── Super Admin Delete Confirm Modal ─────────────────────── */}
      {deleteTarget && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm">
          <div className="bg-white rounded-2xl shadow-2xl w-full max-w-sm mx-4">
            <div className="flex items-center justify-between px-6 py-4 border-b border-gray-100">
              <div className="flex items-center gap-3">
                <div className="p-2 bg-red-50 rounded-lg">
                  <AlertTriangle className="w-5 h-5 text-red-600" />
                </div>
                <h2 className="font-semibold text-gray-800">ยืนยันการลบข้อมูล</h2>
              </div>
              <button onClick={() => setDeleteTarget(null)} className="p-1.5 rounded-lg hover:bg-gray-100 transition">
                <X className="w-4 h-4 text-gray-400" />
              </button>
            </div>
            <div className="p-6 space-y-3">
              <p className="text-sm text-gray-600">คุณต้องการลบคำขอ OT นี้ใช่ไหม? <span className="font-semibold text-red-600">ไม่สามารถกู้คืนได้</span></p>
              <div className="bg-gray-50 rounded-xl p-4 text-sm space-y-1.5">
                <div className="flex justify-between">
                  <span className="text-gray-400">พนักงาน</span>
                  <span className="font-semibold text-gray-800">{deleteTarget.user?.firstName} {deleteTarget.user?.lastName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">วันที่</span>
                  <span className="text-gray-700">{formatDate(deleteTarget.date)}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-gray-400">ชั่วโมง</span>
                  <span className="text-gray-700">{formatHours(deleteTarget.hours)}</span>
                </div>
                <div className="flex justify-between items-center">
                  <span className="text-gray-400">สถานะ</span>
                  <span className={`text-xs font-semibold px-2 py-0.5 rounded-full border ${(STATUS_CONFIG[deleteTarget.status] ?? STATUS_CONFIG.PENDING).bg} ${(STATUS_CONFIG[deleteTarget.status] ?? STATUS_CONFIG.PENDING).color}`}>
                    {(STATUS_CONFIG[deleteTarget.status] ?? STATUS_CONFIG.PENDING).label}
                  </span>
                </div>
              </div>
            </div>
            <div className="flex gap-3 px-6 py-4 border-t border-gray-100 bg-gray-50">
              <button
                onClick={() => setDeleteTarget(null)}
                className="flex-1 py-2 rounded-lg border border-gray-200 text-gray-600 text-sm font-medium hover:bg-gray-100 transition"
              >
                ยกเลิก
              </button>
              <button
                onClick={() => deleteMutation.mutate(deleteTarget.id)}
                disabled={deleteMutation.isPending}
                className="flex-1 py-2 rounded-lg bg-red-600 text-white text-sm font-medium hover:bg-red-700 transition disabled:opacity-50 flex items-center justify-center gap-2"
              >
                <Trash2 className="w-4 h-4" />
                {deleteMutation.isPending ? "กำลังลบ..." : "ลบข้อมูล"}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}