import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Team, TeamType } from "@/types/domain";
function type(value: string): TeamType { const v = value?.toLocaleLowerCase("tr-TR") ?? ""; if (v.includes("kaz")) return "kazi"; if (v.includes("fiber")) return "fiber"; if (v.includes("kablo")) return "kablo"; if (v.includes("aktiv")) return "aktivasyon"; if (v.includes("genel")) return "genel"; return "diger"; }
function template(row:any):Team { return { id:row.id,name:row.name,leaderId:row.leader_personnel_id,phone:row.phone,teamType:type(row.team_type),vehicleId:row.vehicle_id,isActive:row.is_active,memberIds:(row.team_template_members??[]).map((member:any)=>member.personnel_id),createdAt:row.created_at,updatedAt:row.updated_at }; }
async function snapshotTeams():Promise<Team[]> { const { data, error } = await createSupabaseBrowserClient().from("daily_work_plan_teams").select("id,team_type,vehicle_plate,chief_personnel_id,chief_name,chief_phone,updated_at,daily_work_plan_team_members(personnel_id)").order("updated_at", { ascending: false }); if (error) throw error; const seen = new Set<string>(); return (data ?? []).filter((r: any) => { const key = `${r.team_type}|${r.chief_personnel_id ?? r.chief_name}`; if (seen.has(key)) return false; seen.add(key); return true; }).map((r: any) => ({ id: r.id, name: `${r.team_type} · ${r.chief_name}`, leaderId: r.chief_personnel_id, phone: r.chief_phone, teamType: type(r.team_type), vehicleId: null, isActive: true, memberIds: (r.daily_work_plan_team_members ?? []).map((m: any) => m.personnel_id).filter(Boolean), createdAt: r.updated_at, updatedAt: r.updated_at })); }
export const teamsService = {
  async list(): Promise<Team[]> { const {data,error}=await createSupabaseBrowserClient().from("team_templates").select("*,team_template_members(personnel_id)").order("name"); if(error){if(["42P01","PGRST205"].includes(error.code))return snapshotTeams();throw error;} return(data??[]).map(template); },
  async listCustodyTargets():Promise<Team[]> { return snapshotTeams(); },
  async create(input: Omit<Team, "id" | "createdAt" | "updatedAt">): Promise<Team> {
    const s=createSupabaseBrowserClient();
    const {data:user,error:userError}=await s.auth.getUser();if(userError)throw userError;
    const {data,error}=await s.from("team_templates").insert({name:input.name.trim(),team_type:input.teamType,leader_personnel_id:input.leaderId,phone:input.phone||null,vehicle_id:input.vehicleId,is_active:input.isActive,created_by:user.user?.id,updated_by:user.user?.id}).select().single();
    if(error)throw error;
    const memberIds=[...new Set(input.memberIds)];
    if(memberIds.length){const{error:memberError}=await s.from("team_template_members").upsert(memberIds.map(personnelId=>({team_id:data.id,personnel_id:personnelId})),{onConflict:"team_id,personnel_id"});if(memberError)throw memberError;}
    const result=await s.from("team_templates").select("*,team_template_members(personnel_id)").eq("id",data.id).single();if(result.error)throw result.error;return template(result.data);
  },
  async update(id: string, input: Partial<Team>): Promise<Team> {
    const s=createSupabaseBrowserClient();const {data:user,error:userError}=await s.auth.getUser();if(userError)throw userError;
    const payload:Record<string,unknown>={updated_by:user.user?.id};
    if(input.name!==undefined)payload.name=input.name.trim();if(input.teamType!==undefined)payload.team_type=input.teamType;if(input.leaderId!==undefined)payload.leader_personnel_id=input.leaderId;if(input.phone!==undefined)payload.phone=input.phone||null;if(input.vehicleId!==undefined)payload.vehicle_id=input.vehicleId;if(input.isActive!==undefined)payload.is_active=input.isActive;
    const{error}=await s.from("team_templates").update(payload).eq("id",id);if(error)throw error;
    if(input.memberIds){const{data:existing,error:existingError}=await s.from("team_template_members").select("personnel_id").eq("team_id",id);if(existingError)throw existingError;const next=[...new Set(input.memberIds)];const removed=(existing??[]).map(row=>row.personnel_id).filter(personnelId=>!next.includes(personnelId));if(next.length){const{error:upsertError}=await s.from("team_template_members").upsert(next.map(personnelId=>({team_id:id,personnel_id:personnelId})),{onConflict:"team_id,personnel_id"});if(upsertError)throw upsertError;}if(removed.length){const{error:removeError}=await s.from("team_template_members").delete().eq("team_id",id).in("personnel_id",removed);if(removeError)throw removeError;}}
    const result=await s.from("team_templates").select("*,team_template_members(personnel_id)").eq("id",id).single();if(result.error)throw result.error;return template(result.data);
  },
  async remove(id: string): Promise<void> { const{error}=await createSupabaseBrowserClient().from("team_templates").delete().eq("id",id);if(error)throw error; },
};
