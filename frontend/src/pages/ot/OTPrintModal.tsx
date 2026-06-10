/**
 * OTPrintModal.tsx — v3
 * เพิ่ม: filter เดือน, วันที่พิมพ์บนรายงาน PDF, รองรับ filterMonth prop จาก OTList
 */

import { useRef, useState, useMemo, useEffect } from "react";
import { X, Printer, FileText, ChevronDown, User } from "lucide-react";
import { useAuthStore } from "@/store/authStore";
import { useRole } from "@/hooks/useRole";
import { otRateApi } from "@/api/otRateApi";

// ─── OT Rate Config type ───────────────────────────────────────────────────────
interface OTRateConfig {
  weekdayRate: number;     // วันธรรมดา (หลัง 8 ชม.)
  weekendRate: number;     // วันเสาร์-อาทิตย์ (0–8 ชม.)
  weekendOTRate: number;   // วันเสาร์-อาทิตย์ (หลัง 8 ชม.)
  holidayRate: number;     // วันนักขัตฤกษ์ (0–8 ชม.)
  holidayOTRate: number;   // วันนักขัตฤกษ์ (หลัง 8 ชม.) ★ ใหม่
  allowanceNight: number;  // ค้างคืน (บาท)
  allowanceCar3: number;   // ขับรถ > 3 ชม. (บาท)
  allowanceCar6: number;   // ขับรถ > 6 ชม. (บาท)
}

// ─── Types ────────────────────────────────────────────────────────────────────
interface OTRecord {
  id: string;
  date: string;
  startTime: string;
  endTime: string;
  hours: number;
  actualHours?: number;
  actualStart?: string;
  actualEnd?: string;
  reason?: string;
  status: string;
  isAllowanceInstead?: boolean;
  allowanceType?: string;  // "NIGHT" | "CAR3" | "CAR6" — บันทึกโดยผู้อนุมัติ
  user?: { id: string; firstName: string; lastName: string; employeeId?: string };
  userId?: string;
  otType?: { id: string; name: string; multiplier: number };
}

interface Props {
  records: OTRecord[];
  onClose: () => void;
  employeeName?: string;
  dateRange?: { start: string; end: string };
  /** เดือนที่เลือกไว้จาก OTList (YYYY-MM) */
  filterMonth?: string;
}

// ─── Helpers ──────────────────────────────────────────────────────────────────
const THAI_DAYS   = ["อาทิตย์","จันทร์","อังคาร","พุธ","พฤหัสบดี","ศุกร์","เสาร์"];
const THAI_MONTHS = [
  "มกราคม","กุมภาพันธ์","มีนาคม","เมษายน","พฤษภาคม","มิถุนายน",
  "กรกฎาคม","สิงหาคม","กันยายน","ตุลาคม","พฤศจิกายน","ธันวาคม",
];

const fmtDate = (iso: string) => {
  const d = new Date(iso);
  const dd = String(d.getDate()).padStart(2,"0");
  const mm = String(d.getMonth()+1).padStart(2,"0");
  const yy = String(d.getFullYear()).slice(-2);
  return `${dd}/${mm}/${yy} (${THAI_DAYS[d.getDay()]})`;
};
const fmtTime = (t?: string) => t?.slice(0,5) ?? "";
const fmtN = (n: number) => n > 0 ? Number(n.toFixed(2)).toString() : "";
const fmtHoursFull = (h: number) => {
  if (!h || h <= 0) return "0 ชม.";
  const total = Math.round(h * 60);
  const hrs = Math.floor(total / 60), mins = total % 60;
  return hrs === 0 ? `${mins} นาที` : mins === 0 ? `${hrs} ชม.` : `${hrs} ชม. ${mins} นาที`;
};

/** วันที่พิมพ์ — format: วันที่ DD เดือน YYYY (พ.ศ.) */
const getPrintDate = () => {
  const now = new Date();
  const thYear = now.getFullYear() + 543;
  return `${now.getDate()} ${THAI_MONTHS[now.getMonth()]} ${thYear}`;
};

const isTravel  = (rec: OTRecord) => !!rec.isAllowanceInstead || !!rec.reason?.includes("[เบี้ยเลี้ยงการเดินทาง]");
const isWeekday = (rec: OTRecord) => {
  if (rec.otType) {
    const n = rec.otType.name.toLowerCase();
    return n.includes("ธรรมดา") || Math.abs(rec.otType.multiplier - 1.5) < 0.01;
  }
  const day = new Date(rec.date).getDay();
  return day >= 1 && day <= 5;
};

/** กรองเดือน */
const filterByMonth = (records: OTRecord[], month: string) => {
  if (!month) return records;
  return records.filter((r) => {
    if (!r.date) return false;
    const d = new Date(r.date);
    const key = `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}`;
    return key === month;
  });
};

/** กรองพนักงาน */
const filterByEmployee = (records: OTRecord[], userId: string) => {
  if (!userId) return records;
  return records.filter((r) => r.user?.id === userId || r.userId === userId);
};

// ─── Row types ────────────────────────────────────────────────────────────────
interface RegularRow { day: string; details: string; time: string; m1_5: string; h1: string; h3: string; h3ot: string; m1_5_weekend: string }
interface TravelRow  { day: string; details: string; time: string; travelHrs: string; allowance: string; allowanceLabel: string }

// 🔧 Bug1 Fix: Default fallback rates ถ้า server ยังไม่ตอบ (ใช้เป็น loading state เท่านั้น)
const DEFAULT_RATES: OTRateConfig = {
  weekdayRate:    1.5,
  weekendRate:    1.0,
  weekendOTRate:  3.0,
  holidayRate:    3.0,
  holidayOTRate:  3.0,
  allowanceNight: 200,
  allowanceCar3:  200,
  allowanceCar6:  400,
};

function buildRows(records: OTRecord[], rates: OTRateConfig = DEFAULT_RATES) {
  const approved = records
    .filter(r => r.status === "APPROVED")
    .sort((a,b) => ((a.date||"")+(a.actualStart||a.startTime||"")).localeCompare((b.date||"")+(b.actualStart||b.startTime||"")));

  const regular: RegularRow[] = [];
  const travel: TravelRow[] = [];
  const cumMap = new Map<string, number>();

  approved.forEach(rec => {
    const activeHours = Number(rec.actualHours ?? rec.hours) || 0;
    if (!rec.date || activeHours <= 0) return;

    const day     = fmtDate(rec.date);
    const details = (rec.reason || "").replace(/\[เบี้ยเลี้ยงการเดินทาง\]\s*/g,"").trim();
    const sTime   = fmtTime(rec.actualStart || rec.startTime);
    const eTime   = fmtTime(rec.actualEnd   || rec.endTime);
    const timeStr = sTime && eTime ? `${sTime}-${eTime}` : "";
    const userId  = rec.user?.id || rec.userId || "unknown";
    const dayKey  = `${userId}_${rec.date}`;

    if (isTravel(rec)) {
      // คำนวณเบี้ยเลี้ยงจาก allowanceType ที่ผู้อนุมัติเลือกไว้ (เชื่อถือได้มากกว่า reason text)
      let allowance = 0;
      const aType = rec.allowanceType; // "NIGHT" | "CAR3" | "CAR6"
      if (aType === "NIGHT") {
        allowance = rates.allowanceNight;
      } else if (aType === "CAR6") {
        allowance = rates.allowanceCar6;
      } else if (aType === "CAR3") {
        allowance = rates.allowanceCar3;
      } else {
        // fallback: ถ้ายังไม่มี allowanceType (ข้อมูลเก่า) ใช้ logic เดิมจาก reason/ชั่วโมง
        const reasonLower = (rec.reason || "").toLowerCase();
        const isNight = reasonLower.includes("ค้างคืน") || reasonLower.includes("night");
        if (isNight) {
          allowance = rates.allowanceNight;
        } else if (activeHours > 6) {
          allowance = rates.allowanceCar6;
        } else if (activeHours > 3) {
          allowance = rates.allowanceCar3;
        }
      }
      const allowanceLabel = aType === "NIGHT" ? "ค้างคืน" : aType === "CAR6" ? "ขับรถ >6 ชม." : aType === "CAR3" ? "ขับรถ >3 ชม." : "";
      travel.push({
        day,
        details,
        time: timeStr,
        travelHrs: fmtN(activeHours),
        allowance: allowance.toLocaleString(),
        allowanceLabel,
      });
    } else if (isWeekday(rec)) {
      regular.push({ day, details, time: timeStr, m1_5: fmtN(activeHours), h1:"", h3:"", h3ot:"", m1_5_weekend:"" });
    } else {
      const cumHours = cumMap.get(dayKey) ?? 0;
      let h1 = 0, h3 = 0, h3ot = 0, m1_5_weekend = 0;
      const isHoliday = rec.otType?.name?.toLowerCase().includes("นักขัตฤกษ์") ||
                        Math.abs((rec.otType?.multiplier ?? 0) - rates.holidayRate) < 0.01;
      if (cumHours >= 8) {
        // ทุกชั่วโมงหลัง 8 ชม. แล้ว
        if (isHoliday)  { h3ot = activeHours; }
        else            { m1_5_weekend = activeHours; }
      } else {
        const remaining1x = 8 - cumHours;
        if (activeHours <= remaining1x) {
          h1 = activeHours;
        } else {
          h1 = remaining1x;
          const over = activeHours - remaining1x;
          if (isHoliday)  { h3ot = over; }
          else            { m1_5_weekend = over; }
        }
        // ส่วนที่ยังอยู่ใน 0–8 ชม. ของวันนักขัตฤกษ์ ใช้ holidayRate (h3)
        if (isHoliday) { h3 = h1; h1 = 0; }
      }
      cumMap.set(dayKey, cumHours + activeHours);
      regular.push({ day, details, time: timeStr, m1_5: "", h1: fmtN(h1), h3: fmtN(h3), h3ot: fmtN(h3ot), m1_5_weekend: fmtN(m1_5_weekend) });
    }
  });

  const totals = { m1_5:0, h1:0, h3:0, h3ot:0, m1_5_weekend:0, trvHrs:0, trvAllowance:0 };
  regular.forEach(r => {
    if (r.m1_5)         totals.m1_5         += parseFloat(r.m1_5);
    if (r.h1)           totals.h1           += parseFloat(r.h1);
    if (r.h3)           totals.h3           += parseFloat(r.h3);
    if (r.h3ot)         totals.h3ot         += parseFloat(r.h3ot);
    if (r.m1_5_weekend) totals.m1_5_weekend += parseFloat(r.m1_5_weekend);
  });
  travel.forEach(r => {
    if (r.travelHrs) totals.trvHrs       += parseFloat(r.travelHrs);
    if (r.allowance) totals.trvAllowance += parseFloat(r.allowance.replace(/,/g,""));
  });

  return { regular, travel, totals };
}

// ─── Table style constants ────────────────────────────────────────────────────
const thCls = "border border-gray-400 px-2 py-1.5 text-center font-semibold bg-gray-50 text-xs whitespace-nowrap";
const tdCls = "border border-gray-400 px-2 py-1.5 text-xs";
const tdCCls = tdCls + " text-center";

// ─── Component ────────────────────────────────────────────────────────────────
export default function OTPrintModal({ records, onClose, employeeName, dateRange, filterMonth: initMonth = "" }: Props) {
  const { user: currentUser } = useAuthStore();
  const { isManager, isEmployee: isEmp } = useRole();
  const printRef = useRef<HTMLDivElement>(null);
  const [printing, setPrinting] = useState(false);

  // 🔧 Bug1 Fix: ดึง OT Rate Config ที่ใช้งานอยู่จาก server
  const [otRates, setOtRates] = useState<OTRateConfig>(DEFAULT_RATES);
  const [ratesLoaded, setRatesLoaded] = useState(false);
  useEffect(() => {
    otRateApi.getActive()
      .then((res: any) => {
        const d = res?.data;
        if (d) {
          // ใช้ค่าจาก server ตรงๆ ไม่มี fallback hardcode
          setOtRates({
            weekdayRate:    d.weekdayRate,
            weekendRate:    d.weekendRate,
            weekendOTRate:  d.weekendOTRate,
            holidayRate:    d.holidayRate,
            holidayOTRate:  d.holidayOTRate,
            allowanceNight: d.allowanceNight,
            allowanceCar3:  d.allowanceCar3,
            allowanceCar6:  d.allowanceCar6,
          });
        }
        setRatesLoaded(true);
      })
      .catch(() => { setRatesLoaded(true); /* ใช้ DEFAULT_RATES เป็น fallback ฉุกเฉิน */ });
  }, []);

  // ── Local filter state ─────────────────────────────────────────────
  const [selectedMonth, setSelectedMonth]       = useState<string>(initMonth);
  const [selectedEmployee, setSelectedEmployee] = useState<string>("");

  // ── Employee options from records ──────────────────────────────────
  const employeeOptions = useMemo(() => {
    const map = new Map<string, string>();
    records.forEach((r) => {
      if (r.user?.id) map.set(r.user.id, `${r.user.firstName} ${r.user.lastName}`);
    });
    return Array.from(map.entries()).map(([id, name]) => ({ id, name }));
  }, [records]);

  // ── Month options from records ─────────────────────────────────────
  const monthOptions = useMemo(() => {
    const seen = new Set<string>();
    records.forEach((r) => {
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
  }, [records]);

  // ── Apply filters ──────────────────────────────────────────────────
  const filteredRecords = useMemo(() => {
    let r = records;
    if (selectedMonth) r = filterByMonth(r, selectedMonth);
    if (selectedEmployee) r = filterByEmployee(r, selectedEmployee);
    return r;
  }, [records, selectedMonth, selectedEmployee]);

  // ── Derived display values ─────────────────────────────────────────
  const printDate = getPrintDate();
  const name = employeeName
    || (selectedEmployee ? employeeOptions.find(e => e.id === selectedEmployee)?.name : undefined)
    || (currentUser ? `${currentUser.firstName} ${currentUser.lastName}` : "—");

  const monthYear = (() => {
    if (selectedMonth) {
      const [y, m] = selectedMonth.split("-");
      return `${THAI_MONTHS[parseInt(m) - 1]} ${parseInt(y) + 543}`;
    }
    const src = dateRange?.start || filteredRecords.find(r => r.status === "APPROVED")?.date;
    if (!src) return "........................";
    const d = new Date(src);
    return `${THAI_MONTHS[d.getMonth()]} ${d.getFullYear() + 543}`;
  })();

  const dateRangeStr = dateRange ? `${dateRange.start} - ${dateRange.end}` : selectedMonth
    ? (() => {
        const recs = filteredRecords.filter(r => r.status === "APPROVED");
        if (!recs.length) return "—";
        const dates = recs.map(r => r.date).sort();
        return `${dates[0]} - ${dates[dates.length - 1]}`;
      })()
    : "—";

  const { regular, travel, totals } = buildRows(filteredRecords, otRates);

  // ── Print handler ──────────────────────────────────────────────────
  function handlePrint() {
    if (!printRef.current) return;
    setPrinting(true);
    const w = window.open("", "_blank", "width=950,height=720");
    if (!w) { setPrinting(false); return; }
    w.document.write(`<!DOCTYPE html><html><head><meta charset="UTF-8"/>
      <title>ใบบันทึกค่าล่วงเวลา</title>
      <style>
        @import url('https://fonts.googleapis.com/css2?family=Sarabun:wght@400;600;700&display=swap');
        *{box-sizing:border-box;margin:0;padding:0}
        body{font-family:'Sarabun',sans-serif;font-size:13px;color:#111;background:#fff}
        .a4{width:200mm;margin:0 auto;padding:12mm 10mm}
        table{border-collapse:collapse;width:100%;font-size:11px}
        th,td{border:.5pt solid #555;padding:4px 5px}
        th{background:#f8f8f8;text-align:center;font-weight:600;white-space:nowrap}
        .tc{text-align:center}.tr{text-align:right}.bold{font-weight:700}
        .title{font-size:15px;font-weight:700;margin-bottom:6px}
        .info{margin-bottom:10px;font-size:13px;display:flex;justify-content:space-between;align-items:flex-start}
        .info-left{}
        .info-right{text-align:right;font-size:11px;color:#555}
        .footer{display:flex;justify-content:space-between;margin-top:36px}
        .sig{text-align:center}.sig-line{margin-bottom:28px}
        .page-break{page-break-before:always;margin-top:16mm}
        .new-col{background:#e8f5e9}
        @media print{body{-webkit-print-color-adjust:exact}}
      </style></head><body>${printRef.current.innerHTML}</body></html>`);
    w.document.close();
    w.focus();
    setTimeout(() => { w.print(); w.close(); setPrinting(false); }, 600);
  }

  return (
    <div className="fixed inset-0 z-50 flex flex-col bg-slate-900/70 backdrop-blur-sm">
      {/* ── Toolbar ──────────────────────────────────────────────── */}
      <div className="flex-shrink-0 flex items-center justify-between px-6 py-3 bg-slate-800 text-white">
        <div className="flex items-center gap-3">
          <FileText className="w-5 h-5 text-blue-300"/>
          <span className="font-semibold text-sm">พรีวิวใบบันทึกค่าล่วงเวลา — {monthYear}</span>
        </div>
        <div className="flex gap-3">
          <button onClick={handlePrint} disabled={printing || !ratesLoaded}
            className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 disabled:bg-blue-400 text-white text-sm font-medium px-4 py-2 rounded-lg transition">
            <Printer className="w-4 h-4"/>
            {printing ? "กำลังพิมพ์..." : !ratesLoaded ? "กำลังโหลดอัตราโอที..." : "พิมพ์ / บันทึก PDF"}
          </button>
          <button onClick={onClose}
            className="text-slate-300 hover:text-white hover:bg-white/10 p-2 rounded-lg transition">
            <X className="w-5 h-5"/>
          </button>
        </div>
      </div>

      {/* ── Filter bar ───────────────────────────────────────────── */}
      <div className="flex-shrink-0 flex items-center gap-3 px-6 py-3 bg-slate-700 border-t border-slate-600">
        <span className="text-slate-300 text-xs font-medium">กรองข้อมูล:</span>

        {/* Month filter */}
        <div className="relative">
          <select
            value={selectedMonth}
            onChange={(e) => setSelectedMonth(e.target.value)}
            className="pl-3 pr-8 py-1.5 text-sm bg-slate-600 border border-slate-500 text-white rounded-lg
                       focus:outline-none focus:ring-2 focus:ring-blue-400 appearance-none cursor-pointer"
          >
            <option value="">ทุกเดือน</option>
            {monthOptions.map((m) => (
              <option key={m.value} value={m.value}>{m.label}</option>
            ))}
          </select>
          <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300 pointer-events-none" />
        </div>

        {/* Employee filter (Manager only) */}
        {isManager && (
          <div className="relative">
            <User className="absolute left-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300 pointer-events-none" />
            <select
              value={selectedEmployee}
              onChange={(e) => setSelectedEmployee(e.target.value)}
              className="pl-8 pr-8 py-1.5 text-sm bg-slate-600 border border-slate-500 text-white rounded-lg
                         focus:outline-none focus:ring-2 focus:ring-blue-400 appearance-none cursor-pointer"
            >
              <option value="">พนักงานทั้งหมด</option>
              {employeeOptions.map((e) => (
                <option key={e.id} value={e.id}>{e.name}</option>
              ))}
            </select>
            <ChevronDown className="absolute right-2.5 top-1/2 -translate-y-1/2 w-3.5 h-3.5 text-slate-300 pointer-events-none" />
          </div>
        )}

        <span className="text-slate-400 text-xs ml-auto">
          แสดง {filteredRecords.filter(r => r.status === "APPROVED").length} รายการที่อนุมัติ
        </span>
      </div>

      {/* ── Scrollable preview ───────────────────────────────────── */}
      <div className="flex-1 overflow-auto bg-slate-600 py-8 px-4 flex flex-col items-center gap-6">

        {/* ── Hidden print source ── */}
        <div ref={printRef} style={{display:"none"}}>
          {/* Page 1: OT */}
          <div className="a4">
            <div className="title text-center">ใบบันทึกค่าล่วงเวลาประจำเดือน {monthYear}</div>
            <div className="info">
              <div className="info-left">
                <div>ชื่อ: {name}</div>
              </div>
              <div className="info-right">
                <div>วันที่พิมพ์: {printDate}</div>
              </div>
            </div>
            <table>
              <thead>
                <tr>
                  <th style={{width:"14%"}}>วันที่</th>
                  <th style={{width:"26%"}}>งานที่รับผิดชอบ</th>
                  <th style={{width:"10%"}}>ช่วงเวลา</th>
                  <th style={{width:"8%"}}>{otRates.weekdayRate} (M-F)</th>
                  <th style={{width:"8%"}}>{otRates.weekendRate} (Sat-Sun)</th>
                  <th style={{width:"8%"}}>{otRates.weekendOTRate} (Sat-Sun OT)</th>
                  <th style={{width:"8%"}}>{otRates.holidayRate} (Hol)</th>
                  <th style={{width:"8%"}}>{otRates.holidayOTRate} (Hol OT)</th>
                  <th style={{width:"10%"}}>ลายเซ็นต์</th>
                </tr>
              </thead>
              <tbody>
                {regular.length === 0 ? (
                  <tr><td colSpan={9} className="tc" style={{padding:"16px",color:"#888"}}>ไม่มีข้อมูล</td></tr>
                ) : (
                  <>
                    {regular.map((r,i) => (
                      <tr key={i}>
                        <td style={{whiteSpace:"nowrap"}}>{r.day}</td>
                        <td>{r.details}</td>
                        <td className="tc" style={{whiteSpace:"nowrap"}}>{r.time}</td>
                        <td className="tc">{r.m1_5}</td>
                        <td className="tc">{r.h1}</td>
                        <td className="tc">{r.m1_5_weekend}</td>
                        <td className="tc">{r.h3}</td>
                        <td className="tc">{r.h3ot}</td>
                        <td></td>
                      </tr>
                    ))}
                    <tr className="bold">
                      <td colSpan={3} className="tc">รวมยอด</td>
                      <td className="tc">{totals.m1_5 > 0 ? Number(totals.m1_5.toFixed(2)) : ""}</td>
                      <td className="tc">{totals.h1   > 0 ? Number(totals.h1.toFixed(2))   : ""}</td>
                      <td className="tc">{totals.m1_5_weekend > 0 ? Number(totals.m1_5_weekend.toFixed(2)) : ""}</td>
                      <td className="tc">{totals.h3   > 0 ? Number(totals.h3.toFixed(2))   : ""}</td>
                      <td className="tc">{totals.h3ot > 0 ? Number(totals.h3ot.toFixed(2)) : ""}</td>
                      <td></td>
                    </tr>
                  </>
                )}
              </tbody>
            </table>
            <div className="footer">
              <div className="sig"><div className="sig-line">ลงชื่อ โดย</div><div>( ........................................................ )</div></div>
              <div className="sig"><div className="sig-line">อนุมัติ โดย</div><div>( ........................................................ )</div></div>
            </div>
          </div>

          {/* Page 2: Travel */}
          {travel.length > 0 && (
            <div className="a4 page-break">
              <div className="title text-center">ใบบันทึกเบี้ยเลี้ยงการเดินทาง ประจำเดือน {monthYear}</div>
              <div className="info">
                <div className="info-left">
                  <div>ชื่อ: {name}</div>
                </div>
                <div className="info-right">
                  <div>วันที่พิมพ์: {printDate}</div>
                </div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th style={{width:"14%"}}>วันที่</th>
                    <th style={{width:"28%"}}>งานที่รับผิดชอบ</th>
                    <th style={{width:"11%"}}>ช่วงเวลา</th>
                    <th style={{width:"13%"}}>ประเภท</th>
                    <th style={{width:"10%"}}>ชั่วโมง</th>
                    <th style={{width:"13%"}}>เบี้ยเลี้ยง (บาท)</th>
                    <th style={{width:"11%"}}>ลายเซ็นต์</th>
                  </tr>
                </thead>
                <tbody>
                  {travel.map((r,i) => (
                    <tr key={i}>
                      <td style={{whiteSpace:"nowrap"}}>{r.day}</td>
                      <td>{r.details}</td>
                      <td className="tc">{r.time}</td>
                      <td className="tc">{r.allowanceLabel || "-"}</td>
                      <td className="tc">{r.travelHrs}</td>
                      <td className="tc">฿{r.allowance}</td>
                      <td></td>
                    </tr>
                  ))}
                  <tr className="bold">
                    <td colSpan={4} className="tc">รวมยอด</td>
                    <td className="tc">{Number(totals.trvHrs.toFixed(2))}</td>
                    <td className="tc">฿{totals.trvAllowance > 0 ? totals.trvAllowance.toLocaleString() : "0"}</td>
                    <td></td>
                  </tr>
                </tbody>
              </table>
              <div className="footer">
                <div className="sig"><div className="sig-line">ลงชื่อ โดย</div><div>( ........................................................ )</div></div>
                <div className="sig"><div className="sig-line">อนุมัติ โดย</div><div>( ........................................................ )</div></div>
              </div>
            </div>
          )}
        </div>

        {/* ── Visible preview card ─────────────────────────────── */}
        <div className="bg-white rounded-xl shadow-2xl w-full overflow-hidden" style={{maxWidth:800}}>
          <div className="bg-slate-700 text-white px-5 py-3 text-sm font-semibold flex items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <FileText className="w-4 h-4"/>
              ใบบันทึกค่าล่วงเวลาประจำเดือน {monthYear}
            </div>
            <span className="text-slate-300 text-xs font-normal">วันที่พิมพ์: {printDate}</span>
          </div>
          <div className="p-5">
            {/* Summary stats */}
            <div className="grid grid-cols-5 gap-2 mb-4">
              {[
                { label: `${otRates.weekdayRate}× วันธรรมดา`,                              value: fmtHoursFull(totals.m1_5),              color: "bg-blue-50 border-blue-200 text-blue-800"    },
                { label: `${otRates.weekendRate}× เสาร์-อาทิตย์ (0–8 ชม.)`,               value: fmtHoursFull(totals.h1),                color: "bg-amber-50 border-amber-200 text-amber-800"  },
                { label: `${otRates.weekendOTRate}× เสาร์-อาทิตย์ (>8 ชม.)`,              value: fmtHoursFull(totals.m1_5_weekend),      color: "bg-green-50 border-green-200 text-green-800"  },
                { label: `${otRates.holidayRate}× นักขัตฤกษ์ (0–8 ชม.)`,                  value: fmtHoursFull(totals.h3),                color: "bg-red-50 border-red-200 text-red-800"        },
                { label: `${otRates.holidayOTRate}× นักขัตฤกษ์ (>8 ชม.)`,                value: fmtHoursFull(totals.h3ot),              color: "bg-rose-50 border-rose-200 text-rose-800"     },
              ].map(s => (
                <div key={s.label} className={`border rounded-lg p-2.5 text-center ${s.color}`}>
                  <div className="text-xs font-medium opacity-75 mb-1 leading-tight">{s.label}</div>
                  <div className="text-base font-bold">{s.value}</div>
                </div>
              ))}
            </div>
            <div className="grid grid-cols-1 mb-4">
              <div className="border rounded-lg p-2.5 text-center bg-purple-50 border-purple-200 text-purple-800">
                <div className="text-xs font-medium opacity-75 mb-1">เบี้ยเลี้ยงเดินทาง</div>
                <div className="text-base font-bold">฿{totals.trvAllowance.toLocaleString()}</div>
              </div>
            </div>

            {/* OT Table */}
            <div className="overflow-x-auto">
              <table className="w-full border-collapse text-xs">
                <thead>
                  <tr>
                    <th className={thCls} style={{width:"15%"}}>วันที่</th>
                    <th className={thCls} style={{width:"24%"}}>งานที่รับผิดชอบ</th>
                    <th className={thCls} style={{width:"9%"}}>ช่วงเวลา</th>
                    <th className={thCls} style={{width:"8%"}}>{otRates.weekdayRate} (M-F)</th>
                    <th className={thCls} style={{width:"8%"}}>{otRates.weekendRate} (Sat-Sun)</th>
                    <th className={thCls} style={{width:"8%"}}>{otRates.weekendOTRate} (Sat-Sun OT)</th>
                    <th className={thCls} style={{width:"8%"}}>{otRates.holidayRate} (Hol)</th>
                    <th className={thCls} style={{width:"8%"}}>{otRates.holidayOTRate} (Hol OT)</th>
                    <th className={thCls} style={{width:"10%"}}>ลายเซ็นต์</th>
                  </tr>
                </thead>
                <tbody>
                  {regular.length === 0 ? (
                    <tr><td colSpan={9} className="border border-gray-300 text-center py-6 text-gray-400">ไม่มีข้อมูล OT ที่อนุมัติแล้ว</td></tr>
                  ) : (
                    <>
                      {regular.map((r,i) => (
                        <tr key={i} className={i%2===0?"bg-white":"bg-slate-50"}>
                          <td className={tdCls + " whitespace-nowrap"}>{r.day}</td>
                          <td className={tdCls}>{r.details}</td>
                          <td className={tdCCls + " whitespace-nowrap"}>{r.time}</td>
                          <td className={tdCCls}>{r.m1_5}</td>
                          <td className={tdCCls}>{r.h1}</td>
                          <td className={tdCCls}>{r.m1_5_weekend}</td>
                          <td className={tdCCls}>{r.h3}</td>
                          <td className={tdCCls}>{r.h3ot}</td>
                          <td className={tdCCls}></td>
                        </tr>
                      ))}
                      <tr className="bg-slate-100 font-bold">
                        <td colSpan={3} className={tdCCls}>รวมยอด</td>
                        <td className={tdCCls + " text-blue-700"}>{totals.m1_5 > 0 ? Number(totals.m1_5.toFixed(2)) : "—"}</td>
                        <td className={tdCCls + " text-amber-700"}>{totals.h1   > 0 ? Number(totals.h1.toFixed(2))   : "—"}</td>
                        <td className={tdCCls}>{totals.m1_5_weekend > 0 ? Number(totals.m1_5_weekend.toFixed(2)) : "—"}</td>
                        <td className={tdCCls + " text-red-700"}>{totals.h3   > 0 ? Number(totals.h3.toFixed(2))   : "—"}</td>
                        <td className={tdCCls}>{totals.h3ot > 0 ? Number(totals.h3ot.toFixed(2)) : "—"}</td>
                        <td className={tdCCls}></td>
                      </tr>
                    </>
                  )}
                </tbody>
              </table>
            </div>

            <div className="flex justify-between mt-8 pt-4 border-t border-dashed border-slate-300">
              {["ลงชื่อ โดย","อนุมัติ โดย"].map(l => (
                <div key={l} className="text-center text-sm text-slate-600">
                  <div className="mb-7">{l}</div>
                  <div>( ........................................................ )</div>
                </div>
              ))}
            </div>
          </div>
        </div>

        {/* Travel card */}
        {travel.length > 0 && (
          <div className="bg-white rounded-xl shadow-2xl w-full overflow-hidden" style={{maxWidth:800}}>
            <div className="bg-purple-700 text-white px-5 py-3 text-sm font-semibold flex items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <FileText className="w-4 h-4"/>
                ใบบันทึกเบี้ยเลี้ยงการเดินทาง — {monthYear}
              </div>
              <span className="text-purple-200 text-xs font-normal">วันที่พิมพ์: {printDate}</span>
            </div>
            <div className="p-5">
              <div className="overflow-x-auto">
                <table className="w-full border-collapse text-xs">
                  <thead>
                    <tr>
                      <th className={thCls} style={{width:"14%"}}>วันที่</th>
                      <th className={thCls} style={{width:"28%"}}>งาน</th>
                      <th className={thCls} style={{width:"11%"}}>ช่วงเวลา</th>
                      <th className={thCls} style={{width:"13%"}}>ประเภท</th>
                      <th className={thCls} style={{width:"10%"}}>ชั่วโมง</th>
                      <th className={thCls} style={{width:"14%"}}>เบี้ยเลี้ยง (บาท)</th>
                      <th className={thCls} style={{width:"10%"}}>ลายเซ็นต์</th>
                    </tr>
                  </thead>
                  <tbody>
                    {travel.map((r,i) => (
                      <tr key={i} className={i%2===0?"bg-white":"bg-slate-50"}>
                        <td className={tdCls + " whitespace-nowrap"}>{r.day}</td>
                        <td className={tdCls}>{r.details}</td>
                        <td className={tdCCls}>{r.time}</td>
                        <td className={tdCCls}>
                          {r.allowanceLabel ? (
                            <span className={`px-1.5 py-0.5 rounded text-[10px] font-semibold
                              ${r.allowanceLabel === "ค้างคืน"
                                ? "bg-indigo-100 text-indigo-700"
                                : "bg-amber-100 text-amber-700"}`}>
                              {r.allowanceLabel}
                            </span>
                          ) : "-"}
                        </td>
                        <td className={tdCCls}>{r.travelHrs}</td>
                        <td className={tdCCls + " font-semibold text-purple-700"}>฿{r.allowance}</td>
                        <td className={tdCCls}></td>
                      </tr>
                    ))}
                    <tr className="bg-slate-100 font-bold">
                      <td colSpan={4} className={tdCCls}>รวมยอด</td>
                      <td className={tdCCls + " text-purple-700"}>{Number(totals.trvHrs.toFixed(2))}</td>
                      <td className={tdCCls + " text-green-700"}>฿{totals.trvAllowance > 0 ? totals.trvAllowance.toLocaleString() : "0"}</td>
                      <td className={tdCCls}></td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}