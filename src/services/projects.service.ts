import { createCloudflareClient } from "@/lib/cloudflare/client";
import { Project, ProjectCategory, ProjectStatus } from "@/types/domain";
import {
  DEFAULT_PROJECT_PAGE_SIZE,
  MAPPED_PROJECT_TYPE_VALUES,
  PROJECT_TYPE_ALIASES,
  PaginatedResult,
  ProjectCabinet,
  ProjectListFilters,
  ProjectSheet,
  ProjectSheetInput,
  ProjectTrackingUpdate,
  TrackingFilter,
  resolveProjectTypeKey,
} from "@/types/phase4";

const MISSING_SCHEMA_CODES = ["42P01", "42703", "PGRST202", "PGRST204", "PGRST205"];

/**
 * AÅŸama 4 migration'Ä± canlÄ± veritabanÄ±na uygulanmadan Ã¶nce yeni tablo/RPC
 * Ã§aÄŸrÄ±larÄ± hata verir. Bu durumda sayfanÄ±n tamamen kÄ±rÄ±lmamasÄ± iÃ§in
 * eksik ÅŸema hatalarÄ± yumuÅŸatÄ±lÄ±r.
 */
function isMissingSchemaError(error: { code?: string } | null): boolean {
  return !!error?.code && MISSING_SCHEMA_CODES.includes(error.code);
}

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
    isCancelled: row.is_cancelled === true,
    cancellationReason: row.cancellation_reason ?? null,
    cancelledAt: row.cancelled_at ?? null,
    createdAt: row.created_at, updatedAt: row.updated_at,
    projectTypeKey: resolveProjectTypeKey(row.project_type),
    progressPercent: Number(row.progress_percent ?? 0),
    sheetCount: row.sheet_count ?? null, hpCount: row.hp_count ?? null,
    isSingleSheet: row.is_single_sheet === true, projectDate: row.project_date ?? null,
    priorityOrder: row.priority_order ?? null,
    completedByName: row.completed_by_name ?? null,
    currentTeamLeaderName: row.current_team_leader_name ?? null,
  };
}

function toDbProject(input: Partial<Project>) {
  const payload: Record<string, unknown> = {};
  if (input.projectCode !== undefined) payload.project_code = input.projectCode;
  if (input.projectName !== undefined) payload.name = input.projectName;
  if (input.location !== undefined) payload.location = input.location;
  if (input.projectType !== undefined || input.category !== undefined)
    payload.project_type = input.projectType || (input.category === "Diger" ? "DiÄŸer" : input.category);
  if (input.teamLeader !== undefined) payload.team_name = input.teamLeader;
  if (input.startDate !== undefined) payload.received_at = input.startDate;
  if (input.notes !== undefined) payload.description = input.notes;
  if (input.hasObk !== undefined) payload.tracks_obk = input.hasObk;
  if (input.obkPulled !== undefined) payload.obk_pulled = input.hasObk === false ? null : input.obkPulled;
  if (input.hasEk !== undefined) payload.tracks_joint = true;
  if (input.cablePulled !== undefined) payload.cable_pulled = input.cablePulled;
  if (input.hasExcavation !== undefined) payload.tracks_excavation = input.hasExcavation;
  if (input.excavationDone !== undefined) payload.excavation_done = input.hasExcavation === false ? null : input.excavationDone;
  if (input.isArchived !== undefined) payload.is_archived = input.isArchived;
  return payload;
}

function emptyToNull(value?: string | null): string | null {
  const trimmed = (value ?? "").trim();
  return trimmed === "" ? null : trimmed;
}

async function currentUserId(): Promise<string | null> {
  const { data, error } = await createCloudflareClient().auth.getUser();
  if (error) throw error;
  return data.user?.id ?? null;
}

export const projectsService = {
  async listCancelled(): Promise<Project[]> {
    const { data, error } = await createCloudflareClient().from("projects").select("*").eq("is_cancelled", true).eq("is_archived", false).order("cancelled_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapDbProject);
  },

  async cancel(projectId: string, reason: string): Promise<void> {
    const { error } = await createCloudflareClient().rpc("cancel_project", { p_project_id: projectId, p_reason: reason.trim() });
    if (error) throw error;
  },

  async reactivate(projectId: string): Promise<void> {
    const { error } = await createCloudflareClient().rpc("reactivate_cancelled_project", { p_project_id: projectId });
    if (error) throw error;
  },

  async list(): Promise<Project[]> {
    const { data, error } = await createCloudflareClient().from("projects").select("*").order("created_at", { ascending: false });
    if (error) throw error;
    return (data ?? []).map(mapDbProject);
  },

  /**
   * Sunucu tarafÄ± filtreleme + sayfalama. Ã‡aÄŸrÄ± baÅŸÄ±nda gecikme durumlarÄ±
   * yenilenir (refresh_overdue_project_statuses).
   */
  async listPaged(filters: ProjectListFilters = {}): Promise<PaginatedResult<Project>> {
    const cloudflare = createCloudflareClient();

    const { error: refreshError } = await cloudflare.rpc("refresh_overdue_project_statuses");
    if (refreshError && !isMissingSchemaError(refreshError)) throw refreshError;

    const page = Math.max(1, filters.page ?? 1);
    const pageSize = filters.pageSize ?? DEFAULT_PROJECT_PAGE_SIZE;
    const from = (page - 1) * pageSize;
    const to = from + pageSize - 1;
    const sortBy = filters.sortBy ?? "updated_at";
    const ascending = (filters.sortOrder ?? "desc") === "asc";

    let query = cloudflare.from("projects").select("*", { count: "exact" });

    const scope = filters.archiveScope ?? "active";
    if (scope === "active") query = query.eq("is_archived", false);
    else if (scope === "archived") query = query.eq("is_archived", true);

    const typeKey = filters.projectTypeKey ?? "all";
    if (typeKey !== "all") {
      if (typeKey === "DIGER") {
        query = query.not("project_type", "in", `(${MAPPED_PROJECT_TYPE_VALUES.map((v) => `"${v}"`).join(",")})`);
      } else {
        query = query.in("project_type", PROJECT_TYPE_ALIASES[typeKey]);
      }
    }

    const analysisStage = filters.analysisStage ?? "all";
    if (analysisStage !== "all") {
      switch (analysisStage) {
        case "not_started":
          query = query.eq("status", "waiting");
          break;
        case "completed":
          query = query.eq("status", "completed");
          break;
        case "delayed":
          query = query.eq("status", "delayed");
          break;
        case "excavation_waiting":
          query = query.eq("tracks_excavation", true).not("excavation_done", "is", true);
          break;
        case "obk_waiting":
          query = query.eq("status", "in_progress").eq("tracks_obk", true).not("obk_pulled", "is", true);
          break;
        case "cable_waiting":
          query = query.eq("status", "in_progress").eq("cable_pulled", false);
          break;
        case "in_progress":
          query = query.eq("status", "in_progress");
          break;
      }
    } else if (filters.status && filters.status !== "all") {
      query = query.eq("status", filters.status);
    }

    if (filters.location && filters.location !== "all") {
      query = query.eq("location", filters.location);
    }

    const applyTrackingFilter = (
      filter: TrackingFilter | undefined,
      tracksField: string,
      resultField: string
    ) => {
      if (!filter || filter === "all") return;
      if (filter === "tracked") query = query.eq(tracksField, true);
      else if (filter === "untracked") query = query.eq(tracksField, false);
      else query = query.eq(tracksField, true).eq(resultField, filter === "true");
    };

    applyTrackingFilter(filters.obkStatus, "tracks_obk", "obk_pulled");
    applyTrackingFilter(filters.jointStatus, "tracks_joint", "joint_done");
    applyTrackingFilter(filters.cableStatus, "tracks_cable", "cable_pulled");
    applyTrackingFilter(filters.excavationStatus, "tracks_excavation", "excavation_done");

    const term = filters.search?.trim();
    if (term) {
      const escaped = term.replace(/[%_,()]/g, "");
      if (escaped) {
        query = query.or(
          [
            `project_code.ilike.%${escaped}%`,
            `name.ilike.%${escaped}%`,
            `location.ilike.%${escaped}%`,
          ].join(",")
        );
      }
    }

    const { data, error, count } = await query
      .order(sortBy, { ascending })
      .range(from, to);
    if (error) throw error;

    const total = count ?? 0;
    return {
      data: (data ?? []).map(mapDbProject),
      total,
      page,
      pageSize,
      totalPages: Math.max(1, Math.ceil(total / pageSize)),
    };
  },

  /** Konum Ã¶nerileri â€” get_location_suggestions RPC'si, hata halinde distinct listeye dÃ¼ÅŸer. */
  async locationSuggestions(query = "", limit = 20): Promise<string[]> {
    const cloudflare = createCloudflareClient();
    const { data, error } = await cloudflare.rpc("get_location_suggestions", {
      p_query: query,
      p_limit: limit,
    });
    if (!error) return ((data as { value: string }[] | null) ?? []).map((row) => row.value).filter(Boolean);
    if (!isMissingSchemaError(error)) throw error;
    return this.distinctLocations();
  },

  async distinctLocations(): Promise<string[]> {
    const { data, error } = await createCloudflareClient()
      .from("projects")
      .select("location")
      .order("location");
    if (error) throw error;
    return [...new Set<string>((data ?? []).map((row: any) => String(row.location ?? "")).filter(Boolean))];
  },

  async getById(id: string): Promise<Project | null> {
    const { data, error } = await createCloudflareClient().from("projects").select("*").eq("id", id).maybeSingle();
    if (error) throw error;
    return data ? mapDbProject(data) : null;
  },
  async create(input: Omit<Project, "id" | "createdAt" | "updatedAt">): Promise<Project> {
    const cloudflare = createCloudflareClient();
    const { data: userData, error: userError } = await cloudflare.auth.getUser();
    if (userError) throw userError;
    const { data, error } = await cloudflare.from("projects").insert({ ...toDbProject(input), created_by: userData.user?.id, updated_by: userData.user?.id }).select().single();
    if (error) throw error;
    return mapDbProject(data);
  },
  async update(id: string, input: Partial<Project>): Promise<Project> {
    const cloudflare = createCloudflareClient();
    const { data: userData, error: userError } = await cloudflare.auth.getUser();
    if (userError) throw userError;
    const { data, error } = await cloudflare.from("projects").update({ ...toDbProject(input), updated_by: userData.user?.id }).eq("id", id).select().single();
    if (error) throw error;
    return mapDbProject(data);
  },
  async remove(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("projects").delete().eq("id", id);
    if (error) throw error;
  },

  /** Toplu takip alanÄ± gÃ¼ncellemesi â€” mevcut kayÄ±tlarÄ± siler deÄŸil, gÃ¼nceller. */
  async bulkUpdateTracking(updates: ProjectTrackingUpdate[]): Promise<Project[]> {
    if (updates.length === 0) return [];
    const { data, error } = await createCloudflareClient().rpc(
      "bulk_update_project_tracking",
      { p_updates: updates }
    );
    if (error) throw error;
    return ((data as any[]) ?? []).map(mapDbProject);
  },

  /** HP odaklÄ± proje + paftalarÄ± tek iÅŸlemde (atomik) oluÅŸturur. */
  async createHpProject(
    project: {
      project_code: string;
      name: string;
      location: string;
      description?: string | null;
      received_at?: string | null;
      hp_count?: number | null;
      tracks_excavation?: boolean;
    },
    sheets: ProjectSheetInput[]
  ): Promise<Project> {
    const { data, error } = await createCloudflareClient().rpc(
      "create_hp_project_with_sheets",
      {
        p_project: {
          project_code: project.project_code.trim(),
          name: project.name.trim(),
          location: project.location.trim(),
          description: emptyToNull(project.description),
          received_at: project.received_at ?? null,
          hp_count: project.hp_count ?? null,
          tracks_excavation: project.tracks_excavation ?? false,
        },
        p_sheets: sheets.map((sheet) => ({
          sheet_no: sheet.sheet_no.trim(),
          address: emptyToNull(sheet.address),
          location: emptyToNull(sheet.location),
          coordinates: emptyToNull(sheet.coordinates),
          hp_count: sheet.hp_count ?? 0,
          notes: emptyToNull(sheet.notes),
          tracks_excavation: sheet.tracks_excavation ?? false,
        })),
      }
    );
    if (error) throw error;
    return mapDbProject(data);
  },

  // -------------------------------------------------------------------------
  // Pafta yÃ¶netimi
  // -------------------------------------------------------------------------
  async listSheets(projectId: string): Promise<ProjectSheet[]> {
    const { data, error } = await createCloudflareClient()
      .from("project_sheets")
      .select("*, cables:project_sheet_cables(*), progress:project_sheet_progress(*)")
      .eq("project_id", projectId)
      .order("created_at");
    if (error) {
      if (isMissingSchemaError(error)) return [];
      throw error;
    }
    return (data ?? []) as ProjectSheet[];
  },

  async createSheet(projectId: string, input: ProjectSheetInput): Promise<void> {
    const sheetNo = input.sheet_no.trim();
    const { error } = await createCloudflareClient().from("project_sheets").insert({
      project_id: projectId,
      name: sheetNo,
      sheet_no: sheetNo,
      address: emptyToNull(input.address),
      location: emptyToNull(input.location),
      coordinates: emptyToNull(input.coordinates),
      notes: emptyToNull(input.notes),
      hp_count: input.hp_count ?? null,
      tracks_excavation: input.tracks_excavation ?? false,
      created_by: await currentUserId(),
    });
    if (error) throw error;
  },

  async updateSheet(
    id: string,
    input: Partial<{
      sheet_no: string;
      address: string | null;
      location: string | null;
      coordinates: string | null;
      notes: string | null;
      hp_count: number | null;
      manual_status: string;
      tracks_cable: boolean;
      tracks_joint: boolean;
      tracks_obk: boolean;
      tracks_excavation: boolean;
      completed_by_personnel_id: string | null;
      completed_by_name: string | null;
      current_team_leader_personnel_id: string | null;
      current_team_leader_name: string | null;
    }>
  ): Promise<void> {
    const payload: Record<string, unknown> = {};
    if (input.sheet_no !== undefined) {
      payload.sheet_no = input.sheet_no.trim();
      payload.name = input.sheet_no.trim();
    }
    if (input.address !== undefined) payload.address = emptyToNull(input.address);
    if (input.location !== undefined) payload.location = emptyToNull(input.location);
    if (input.coordinates !== undefined) payload.coordinates = emptyToNull(input.coordinates);
    if (input.notes !== undefined) payload.notes = emptyToNull(input.notes);
    if (input.hp_count !== undefined) payload.hp_count = input.hp_count;
    if (input.manual_status !== undefined) payload.manual_status = input.manual_status;
    if (input.tracks_cable !== undefined) payload.tracks_cable = input.tracks_cable;
    if (input.tracks_joint !== undefined) payload.tracks_joint = input.tracks_joint;
    if (input.tracks_obk !== undefined) payload.tracks_obk = input.tracks_obk;
    if (input.tracks_excavation !== undefined) payload.tracks_excavation = input.tracks_excavation;
    if (input.completed_by_personnel_id !== undefined)
      payload.completed_by_personnel_id = input.completed_by_personnel_id;
    if (input.completed_by_name !== undefined)
      payload.completed_by_name = emptyToNull(input.completed_by_name);
    if (input.current_team_leader_personnel_id !== undefined)
      payload.current_team_leader_personnel_id = input.current_team_leader_personnel_id;
    if (input.current_team_leader_name !== undefined)
      payload.current_team_leader_name = emptyToNull(input.current_team_leader_name);
    if (Object.keys(payload).length === 0) return;

    const { error } = await createCloudflareClient()
      .from("project_sheets")
      .update(payload)
      .eq("id", id);
    if (error) throw error;
  },

  async removeSheet(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("project_sheets").delete().eq("id", id);
    if (error) throw error;
  },

  async addSheetCable(sheetId: string, fiberCount: number, quantity: number): Promise<void> {
    const { error } = await createCloudflareClient().from("project_sheet_cables").insert({
      sheet_id: sheetId,
      fiber_count: fiberCount,
      quantity,
      created_by: await currentUserId(),
    });
    if (error) throw error;
  },

  async removeSheetCable(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("project_sheet_cables").delete().eq("id", id);
    if (error) throw error;
  },

  async addSheetProgress(input: {
    sheet_id: string;
    cable_id: string | null;
    stage: string;
    quantity: number;
    team_leader_personnel_id: string | null;
    team_leader_name: string;
    progress_date: string;
    notes?: string | null;
  }): Promise<void> {
    const { error } = await createCloudflareClient().from("project_sheet_progress").insert({
      sheet_id: input.sheet_id,
      cable_id: input.stage === "cable" ? input.cable_id : null,
      stage: input.stage,
      quantity: input.quantity,
      team_leader_personnel_id: input.team_leader_personnel_id,
      team_leader_name: input.team_leader_name.trim(),
      progress_date: input.progress_date,
      notes: emptyToNull(input.notes),
      created_by: await currentUserId(),
    });
    if (error) throw error;
  },

  async removeSheetProgress(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("project_sheet_progress").delete().eq("id", id);
    if (error) throw error;
  },

  // -------------------------------------------------------------------------
  // Dolap yÃ¶netimi
  // -------------------------------------------------------------------------
  async listCabinets(projectId: string): Promise<ProjectCabinet[]> {
    const { data, error } = await createCloudflareClient()
      .from("project_cabinets")
      .select("*, progress:project_cabinet_progress(*)")
      .eq("project_id", projectId)
      .order("cabinet_type")
      .order("cabinet_no");
    if (error) {
      if (isMissingSchemaError(error)) return [];
      throw error;
    }
    return (data ?? []) as ProjectCabinet[];
  },

  async createCabinet(
    projectId: string,
    input: {
      cabinet_type: string;
      cabinet_no: number;
      sd_code: string;
      location?: string | null;
      coordinates?: string | null;
      notes?: string | null;
      tracks_excavation?: boolean;
    }
  ): Promise<void> {
    const { error } = await createCloudflareClient().from("project_cabinets").insert({
      project_id: projectId,
      cabinet_type: input.cabinet_type,
      cabinet_no: input.cabinet_no,
      sd_code: input.sd_code.trim(),
      name: `${input.cabinet_type} Â· SD ${input.sd_code.trim()}`,
      location: emptyToNull(input.location),
      coordinates: emptyToNull(input.coordinates),
      notes: emptyToNull(input.notes),
      tracks_excavation: input.tracks_excavation ?? false,
      created_by: await currentUserId(),
    });
    if (error) throw error;
  },

  async updateCabinet(
    id: string,
    input: Partial<{
      location: string | null;
      coordinates: string | null;
      notes: string | null;
      tracks_excavation: boolean;
    }>
  ): Promise<void> {
    const payload: Record<string, unknown> = {};
    if (input.location !== undefined) payload.location = emptyToNull(input.location);
    if (input.coordinates !== undefined) payload.coordinates = emptyToNull(input.coordinates);
    if (input.notes !== undefined) payload.notes = emptyToNull(input.notes);
    if (input.tracks_excavation !== undefined) payload.tracks_excavation = input.tracks_excavation;
    if (Object.keys(payload).length === 0) return;

    const { error } = await createCloudflareClient()
      .from("project_cabinets")
      .update(payload)
      .eq("id", id);
    if (error) throw error;
  },

  async removeCabinet(id: string): Promise<void> {
    const { error } = await createCloudflareClient().from("project_cabinets").delete().eq("id", id);
    if (error) throw error;
  },

  /** AÅŸama kaydÄ± upsert edilir; aynÄ± aÅŸama tekrar girilirse gÃ¼ncellenir. */
  async saveCabinetProgress(input: {
    cabinet_id: string;
    stage: string;
    cable_info?: string | null;
    energy_cable_info?: string | null;
    transfer_info?: string | null;
    team_leader_personnel_id: string | null;
    team_leader_name: string;
    progress_date: string;
    notes?: string | null;
  }): Promise<void> {
    const { error } = await createCloudflareClient()
      .from("project_cabinet_progress")
      .upsert(
        {
          cabinet_id: input.cabinet_id,
          stage: input.stage,
          cable_info: emptyToNull(input.cable_info),
          energy_cable_info: emptyToNull(input.energy_cable_info),
          transfer_info: emptyToNull(input.transfer_info),
          team_leader_personnel_id: input.team_leader_personnel_id,
          team_leader_name: input.team_leader_name.trim(),
          progress_date: input.progress_date,
          notes: emptyToNull(input.notes),
          created_by: await currentUserId(),
        },
        { onConflict: "cabinet_id,stage" }
      );
    if (error) throw error;
  },

  async removeCabinetProgress(id: string): Promise<void> {
    const { error } = await createCloudflareClient()
      .from("project_cabinet_progress")
      .delete()
      .eq("id", id);
    if (error) throw error;
  },
};

