import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { AttendanceRecord, AttendanceStatus } from "@/types/domain";

const toDbStatus: Record<AttendanceStatus, string> = { worked: "worked", absent: "absent", leave: "leave", report: "medical_report", week_off: "weekly_rest" };
const fromDbStatus: Record<string, AttendanceStatus> = { worked: "worked", absent: "absent", unexcused_absence: "absent", leave: "leave", medical_report: "report", weekly_rest: "week_off" };
function map(row: any): AttendanceRecord { return { id: row.id, personnelId: row.personnel_id, date: row.attendance_date, status: fromDbStatus[row.status] ?? "absent", updatedBy: row.updated_by ?? "", updatedAt: row.updated_at }; }
export const attendanceService = {
  async listByMonth(yearMonth: string) { const { data, error } = await createSupabaseBrowserClient().from("attendance_records").select("*").gte("attendance_date", `${yearMonth}-01`).lte("attendance_date", `${yearMonth}-31`); if (error) throw error; return (data ?? []).map(map); },
  async upsertOne(personnelId: string, date: string, status: AttendanceStatus, updatedBy: string) { const { data, error } = await createSupabaseBrowserClient().from("attendance_records").upsert({ personnel_id: personnelId, attendance_date: date, status: toDbStatus[status], updated_by: updatedBy, is_auto_generated: false }, { onConflict: "personnel_id,attendance_date" }).select().single(); if (error) throw error; return map(data); },
  async bulkUpsert(changes: { personnelId: string; date: string; status: AttendanceStatus }[], updatedBy: string) { if (!changes.length) return; const { error } = await createSupabaseBrowserClient().from("attendance_records").upsert(changes.map(c => ({ personnel_id: c.personnelId, attendance_date: c.date, status: toDbStatus[c.status], updated_by: updatedBy, is_auto_generated: false })), { onConflict: "personnel_id,attendance_date" }); if (error) throw error; },
};
