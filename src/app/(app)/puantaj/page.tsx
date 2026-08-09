"use client";

import { useEffect, useMemo, useState } from "react";
import { Save, ChevronLeft, ChevronRight } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionGate } from "@/components/shared/permission-gate";
import { AttendanceGrid, AttendanceCellChange } from "@/modules/attendance/components/attendance-grid";
import { attendanceService } from "@/services/attendance.service";
import { personnelService } from "@/services/personnel.service";
import { Personnel, AttendanceRecord, AttendanceStatus, ATTENDANCE_STATUS_LABELS, ATTENDANCE_STATUS_SYMBOLS } from "@/types/domain";
import { useAuth } from "@/hooks/use-auth";

const MONTH_NAMES = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

export default function PuantajPage() {
  const { profile } = useAuth();
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-12
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [pendingChanges, setPendingChanges] = useState<Map<string, AttendanceStatus>>(new Map());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
  const totalDays = daysInMonth(year, month);

  async function load() {
    setLoading(true);
    const [p, r] = await Promise.all([personnelService.list(), attendanceService.listByMonth(yearMonth)]);
    setPersonnel(p.filter((x) => x.isActive));
    setRecords(r);
    setPendingChanges(new Map());
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [yearMonth]);

  function handleCellChange(change: AttendanceCellChange) {
    const key = `${change.personnelId}::${change.date}`;
    setPendingChanges((prev) => new Map(prev).set(key, change.status));
  }

  async function handleSave() {
    if (!profile || pendingChanges.size === 0) return;
    setSaving(true);
    try {
      const changes = Array.from(pendingChanges.entries()).map(([key, status]) => {
        const [personnelId, date] = key.split("::");
        return { personnelId, date, status };
      });
      await attendanceService.bulkUpsert(changes, profile.id);
      toast.success(`${changes.length} kayıt kaydedildi.`);
      load();
    } catch {
      toast.error("Kaydetme başarısız.");
    } finally {
      setSaving(false);
    }
  }

  function changeMonth(delta: number) {
    let newMonth = month + delta;
    let newYear = year;
    if (newMonth > 12) { newMonth = 1; newYear += 1; }
    if (newMonth < 1) { newMonth = 12; newYear -= 1; }
    setMonth(newMonth);
    setYear(newYear);
  }

  const summary = useMemo(() => {
    const merged = new Map<string, AttendanceStatus>();
    for (const r of records) merged.set(`${r.personnelId}::${r.date}`, r.status);
    for (const [key, status] of pendingChanges) merged.set(key, status);

    const counts: Record<AttendanceStatus, number> = { worked: 0, absent: 0, leave: 0, report: 0, week_off: 0 };
    for (const status of merged.values()) counts[status]++;
    return counts;
  }, [records, pendingChanges]);

  return (
    <div>
      <PageHeader
        title="Puantaj"
        description="Aylık personel devam takibi"
        actions={
          <PermissionGate permission="attendance.update">
            <Button onClick={handleSave} disabled={saving || pendingChanges.size === 0}>
              <Save className="h-4 w-4" />
              {saving ? "Kaydediliyor..." : `Kaydet${pendingChanges.size > 0 ? ` (${pendingChanges.size})` : ""}`}
            </Button>
          </PermissionGate>
        }
      />

      <div className="flex items-center gap-2 mb-4">
        <Button variant="outline" size="icon" onClick={() => changeMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="text-sm font-medium text-foreground w-32 text-center">{MONTH_NAMES[month - 1]} {year}</span>
        <Button variant="outline" size="icon" onClick={() => changeMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      <div className="flex flex-wrap gap-3 mb-4">
        {(Object.keys(ATTENDANCE_STATUS_LABELS) as AttendanceStatus[]).map((s) => (
          <div key={s} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-semibold">{ATTENDANCE_STATUS_SYMBOLS[s]}</span> {ATTENDANCE_STATUS_LABELS[s]}: {summary[s]}
          </div>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-96" />
      ) : (
        <AttendanceGrid
          personnel={personnel}
          daysInMonth={totalDays}
          yearMonth={yearMonth}
          records={records}
          pendingChanges={pendingChanges}
          onCellChange={handleCellChange}
        />
      )}
    </div>
  );
}
