import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import { AttendanceRecord, AttendanceStatus } from "@/types/domain";
import { AttendanceMonthNote, AttendancePeriod } from "@/types/phase5";

const toDbStatus: Record<AttendanceStatus, string> = { worked: "worked", absent: "absent", leave: "leave", report: "medical_report", week_off: "weekly_rest" };
const fromDbStatus: Record<string, AttendanceStatus> = { worked: "worked", absent: "absent", unexcused_absence: "absent", leave: "leave", medical_report: "report", weekly_rest: "week_off" };
function map(row: any): AttendanceRecord { return { id: row.id, personnelId: row.personnel_id, date: row.attendance_date, status: fromDbStatus[row.status] ?? "absent", updatedBy: row.updated_by ?? "", updatedAt: row.updated_at }; }
export const attendanceService = {
  async ensureSundays(year:number,month:number){const{error}=await createSupabaseBrowserClient().rpc("ensure_sunday_attendance_for_month",{p_year:year,p_month:month});if(error)throw error;},
  async listByMonth(yearMonth: string) { const now=new Date();const istanbul=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hour12:false}).formatToParts(now);const part=(type:string)=>istanbul.find(item=>item.type===type)?.value??"";const today=`${part("year")}-${part("month")}-${part("day")}`;const hour=Number(part("hour"));const maximum=hour>=9?today:new Date(`${today}T12:00:00Z`).toISOString().slice(0,10);const{data,error}=await createSupabaseBrowserClient().from("attendance_records").select("*").gte("attendance_date",`${yearMonth}-01`).lte("attendance_date",`${yearMonth}-31`);if(error)throw error;return(data??[]).filter((row:any)=>row.attendance_date<(hour>=9?"9999-99-99":today)&&row.attendance_date<=maximum).map(map); },
  async upsertOne(personnelId: string, date: string, status: AttendanceStatus, updatedBy: string) { const { data, error } = await createSupabaseBrowserClient().from("attendance_records").upsert({ personnel_id: personnelId, attendance_date: date, status: toDbStatus[status], updated_by: updatedBy, is_auto_generated: false }, { onConflict: "personnel_id,attendance_date" }).select().single(); if (error) throw error; return map(data); },
  async bulkUpsert(changes: { personnelId: string; date: string; status: AttendanceStatus }[], updatedBy: string) { if (!changes.length) return; const { error } = await createSupabaseBrowserClient().from("attendance_records").upsert(changes.map(c => ({ personnel_id: c.personnelId, attendance_date: c.date, status: toDbStatus[c.status], updated_by: updatedBy, is_auto_generated: false })), { onConflict: "personnel_id,attendance_date" }); if (error) throw error; },

  /** Ay bazlı tek satırlık puantaj notu. Migration uygulanmadıysa null döner. */
  async getMonthNote(year: number, month: number): Promise<AttendanceMonthNote | null> {
    const { data, error } = await createSupabaseBrowserClient()
      .from("attendance_month_notes").select("*").eq("year", year).eq("month", month).maybeSingle();
    if (error) { if (isMissingSchemaError(error)) return null; throw error; }
    if (!data) return { year, month, notes: "", updatedAt: null };
    return { year: data.year, month: data.month, notes: data.notes ?? "", updatedAt: data.updated_at ?? null };
  },

  /** Aynı ay için upsert; mevcut not korunarak üzerine yazılır, kayıt silinmez. */
  async saveMonthNote(year: number, month: number, notes: string): Promise<void> {
    const supabase = createSupabaseBrowserClient();
    const { data: user, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    const { error } = await supabase.from("attendance_month_notes")
      .upsert({ year, month, notes, updated_by: user.user?.id }, { onConflict: "year,month" });
    if (error) {
      if (isMissingSchemaError(error)) throw new Error("Puantaj notu tablosu henüz oluşturulmamış. Aşama 5 migration'ını uygulayın.");
      throw error;
    }
  },

  /** Kayıt bulunan puantaj dönemleri (arşiv). Migration uygulanmadıysa boş liste. */
  async listPeriods(): Promise<AttendancePeriod[]> {
    const { data, error } = await createSupabaseBrowserClient().rpc("get_attendance_periods");
    if (error) { if (isMissingSchemaError(error)) return []; throw error; }
    return ((data ?? []) as any[]).map((row) => ({
      year: Number(row.year), month: Number(row.month),
      recordCount: Number(row.record_count ?? 0),
      personnelCount: Number(row.personnel_count ?? 0),
      workedDays: Number(row.worked_days ?? 0),
    }));
  },
};
