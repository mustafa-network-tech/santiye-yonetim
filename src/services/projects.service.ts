import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { Project, ProjectCategory, ProjectStatus } from "@/types/domain";

function category(value: string): ProjectCategory {
  return (["BF", "GF", "BGFD", "Kurumsal"] as string[]).includes(value)
    ? (value as ProjectCategory)
    : "Diger";
}

function status(value: string): ProjectStatus {
  return value === "excavation_permit_waiting" ? "excavation_permit_pending" : value as ProjectStatus;
}

function mapDbProject(row: any): Project {
  return {
    id: row.id, projectCode: row.project_code, projectName: row.name,
    location: row.location, category: category(row.project_type), projectType: row.project_type,
    status: status(row.status), priority: "normal", teamId: null, teamLeader: row.team_name,
    startDate: row.received_at, targetDate: null, completedDate: row.completed_at,
    notes: row.description ?? row.progress_notes, hasEk: row.tracks_joint,
    hasObk: row.tracks_obk, obkPulled: row.obk_pulled === true,
    cablePulled: row.cable_pulled === true, hasExcavation: row.tracks_excavation,
    excavationDone: row.excavation_done === true, isArchived: row.is_archived,
    createdAt: row.created_at, updatedAt: row.updated_at,
  };
}

function toDbProject(input: Partial<Project>) {
  const payload: Record<string, unknown> = {};
  if (input.projectCode !== undefined) payload.project_code = input.projectCode;
  if (input.projectName !== undefined) payload.name = input.projectName;
  if (input.location !== undefined) payload.location = input.location;
  if (input.projectType !== undefined || input.category !== undefined)
    payload.project_type = input.projectType || (input.category === "Diger" ? "Diğer" : input.category);
  if (input.teamLeader !== undefined) payload.team_name = input.teamLeader;
  if (input.startDate !== undefined) payload.received_at = input.startDate;
  if (input.notes !== undefined) payload.description = input.notes;
  if (input.hasObk !== undefined) payload.tracks_obk = input.hasObk;
  if (input.obkPulled !== undefined) payload.obk_pulled = input.hasObk === false ? null : input.obkPulled;
  if (input.hasEk !== undefined) payload.tracks_joint = true;
  if (input.cablePulled !== undefined) payload.cable_pulled = input.cablePulled;
  if (input.hasExcavation !== undefined) payload.tracks_excavation = input.hasExcavation;
  if (input.excavationDone !== undefined) payload.excavation_done = input.hasExcavation === false ? null : input.excavationDone;
  return payload;
}

export const projectsService = {
  async list(): Promise<Project[]> {
    const { data, error } = await createSupabaseBrowserClient().from("projects").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapDbProject);
  },
  async getById(id: string): Promise<Project | null> {
    const { data, error } = await createSupabaseBrowserClient().from("projects").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapDbProject(data) : null;
  },
  async create(input: Omit<Project, "id" | "createdAt" | "updatedAt">): Promise<Project> {
    const supabase = createSupabaseBrowserClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    const { data, error } = await supabase.from("projects").insert({ ...toDbProject(input), created_by: userData.user?.id, updated_by: userData.user?.id }).select().single();
    if (error) throw error;
    return mapDbProject(data);
  },
  async update(id: string, input: Partial<Project>): Promise<Project> {
    const supabase = createSupabaseBrowserClient();
    const { data: userData, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    const { data, error } = await supabase.from("projects").update({ ...toDbProject(input), updated_by: userData.user?.id }).eq("id", id).select().single();
    if (error) throw error;
    return mapDbProject(data);
  },
  async remove(id: string): Promise<void> {
    const { error } = await createSupabaseBrowserClient().from("projects").delete().eq("id", id);
    if (error) throw error;
  },
};
