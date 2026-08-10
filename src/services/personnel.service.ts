import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Personnel } from "@/types/domain";
export interface PersonnelAttendanceSummary { personnel_id:string;month_worked:number;month_absent:number;month_leave:number;month_medical_report:number;month_weekly_rest:number;year_worked:number;year_leave:number;year_medical_report:number; }

function splitName(fullName: string): [string, string] {
  const parts = (fullName || "").trim().split(/\s+/);
  return [parts.shift() || "", parts.join(" ")];
}
function mapDbPersonnel(row: any): Personnel {
  const [firstName, lastName] = splitName(row.full_name);
  return { id: row.id, tcIdentityNumber: row.tc_identity_number, firstName, lastName, phone: row.phone ?? "", position: row.job_title ?? "",
    teamId: null, isTeamLeader: false, hireDate: row.employment_start_date ?? row.created_at.slice(0, 10),
    terminationDate: row.employment_end_date, isActive: row.is_active, annualLeaveEntitlement: 0,
    leaveUsed: 0, monthlySalary: Number(row.monthly_salary ?? 0), note: row.notes, createdAt: row.created_at, updatedAt: row.updated_at };
}
function toDb(input: Partial<Personnel>) {
  const out: Record<string, unknown> = {};
  if (input.firstName !== undefined || input.lastName !== undefined)
    out.full_name = `${input.firstName ?? ""} ${input.lastName ?? ""}`.trim();
  if (input.phone !== undefined) out.phone = input.phone || null;
  if (input.tcIdentityNumber !== undefined) out.tc_identity_number = input.tcIdentityNumber || null;
  if (input.position !== undefined) out.job_title = input.position || null;
  if (input.monthlySalary !== undefined) out.monthly_salary = input.monthlySalary;
  if (input.hireDate !== undefined) out.employment_start_date = input.hireDate;
  if (input.terminationDate !== undefined) out.employment_end_date = input.terminationDate;
  if (input.isActive !== undefined) out.is_active = input.isActive;
  if (input.note !== undefined) out.notes = input.note;
  return out;
}
export const personnelService = {
  async attendanceSummaries(year:number,month:number):Promise<PersonnelAttendanceSummary[]>{const{data,error}=await createSupabaseBrowserClient().rpc("get_personnel_list_summaries",{p_year:year,p_month:month});if(error)throw error;return(data??[]) as PersonnelAttendanceSummary[];},
  async list() { const { data, error } = await createSupabaseBrowserClient().from("personnel").select("*").order("full_name"); if (error) throw error; return (data ?? []).map(mapDbPersonnel); },
  async getById(id: string) { const { data, error } = await createSupabaseBrowserClient().from("personnel").select("*").eq("id", id).maybeSingle(); if (error) throw error; return data ? mapDbPersonnel(data) : null; },
  async create(input: Omit<Personnel, "id" | "createdAt" | "updatedAt">) { const s = createSupabaseBrowserClient(); const { data: u, error: ue } = await s.auth.getUser(); if (ue) throw ue; const { data, error } = await s.from("personnel").insert({ ...toDb(input), created_by: u.user?.id, updated_by: u.user?.id }).select().single(); if (error) throw error; return mapDbPersonnel(data); },
  async update(id: string, input: Partial<Personnel>) { const s = createSupabaseBrowserClient(); const { data: u, error: ue } = await s.auth.getUser(); if (ue) throw ue; const { data, error } = await s.from("personnel").update({ ...toDb(input), updated_by: u.user?.id }).eq("id", id).select().single(); if (error) throw error; return mapDbPersonnel(data); },
  async deactivate(id: string) { const { error } = await createSupabaseBrowserClient().from("personnel").update({ is_active: false, employment_end_date: new Date().toISOString().slice(0, 10) }).eq("id", id); if (error) throw error; },
};
