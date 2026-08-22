import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import { DailyWorkPlan, DailyWorkPlanTeamEntry, WorkPlanAbsence } from "@/types/domain";
import { WorkPlanDraft, WorkPlanMonth, WorkPlanSuggestions } from "@/types/phase5";

type SupabaseErrorLike = { message?: string; details?: string; hint?: string; code?: string };

function databaseError(context: string, error: SupabaseErrorLike): Error {
  const detail = error.details || error.hint || error.message || error.code || "Bilinmeyen veritabanı hatası";
  return new Error(`${context}: ${detail}`);
}

const selection = "*,daily_work_plan_teams(*,daily_work_plan_team_members(*)),daily_work_plan_absences(*)";

/** Europe/Istanbul takvimine göre bugünün YYYY-MM-DD karşılığı. */
export function istanbulToday(): string {
  const parts = new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul", year: "numeric", month: "2-digit", day: "2-digit" }).formatToParts(new Date());
  const part = (type: string) => parts.find((item) => item.type === type)?.value ?? "";
  return `${part("year")}-${part("month")}-${part("day")}`;
}

function mapDraft(row: any): WorkPlanDraft {
  return {
    id: row.id,
    title: row.title ?? "",
    planDate: row.plan_date,
    notes: row.notes ?? null,
    teams: Array.isArray(row.teams) ? row.teams : [],
    absences: Array.isArray(row.absences) ? row.absences : [],
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function map(row: any): DailyWorkPlan {
  return {
    id: row.id,
    date: row.plan_date,
    createdBy: row.created_by ?? "",
    createdAt: row.created_at,
    updatedAt: row.updated_at,
    entries: (row.daily_work_plan_teams ?? [])
      .sort((a: any, b: any) => a.sort_order - b.sort_order)
      .map((entry: any) => ({
        id: entry.id,
        teamId: entry.id,
        leaderPersonnelId: entry.chief_personnel_id,
        memberPersonnelIds: (entry.daily_work_plan_team_members ?? [])
          .filter((member: any) => !member.is_chief)
          .map((member: any) => member.personnel_id)
          .filter(Boolean),
        teamType: entry.team_type,
        vehicleId: null,
        projectName: entry.project_name,
        projectCode: entry.project_code === "-" ? "" : entry.project_code,
        memberSnapshots: (entry.daily_work_plan_team_members ?? [])
          .sort((a: any, b: any) => a.sort_order - b.sort_order)
          .map((member: any) => ({ personnelId: member.personnel_id, fullName: member.full_name, phone: member.phone, jobTitle: member.job_title ?? "", isChief: member.is_chief })),
        vehiclePlateSnapshot: entry.vehicle_plate,
      })),
    absences: (row.daily_work_plan_absences ?? []).map((absence: any) => ({
      personnelId: absence.personnel_id,
      fullName: absence.full_name,
      status: absence.status,
    })),
  };
}

export const workPlansService = {
  async getByDate(date: string) {
    const { data, error } = await createSupabaseBrowserClient()
      .from("daily_work_plans").select(selection).eq("plan_date", date).maybeSingle();
    if (error) throw databaseError("Plan okunamadı", error);
    return data ? map(data) : null;
  },

  async listRecent(limit = 14) {
    const { data, error } = await createSupabaseBrowserClient()
      .from("daily_work_plans").select(selection).order("plan_date", { ascending: false }).limit(limit);
    if (error) throw databaseError("Plan geçmişi okunamadı", error);
    return (data ?? []).map(map);
  },

  async getLatestBefore(date: string) {
    const { data, error } = await createSupabaseBrowserClient()
      .from("daily_work_plans").select(selection).lt("plan_date", date)
      .order("plan_date", { ascending: false }).limit(1).maybeSingle();
    if (error) throw databaseError("Son plan okunamadı", error);
    return data ? map(data) : null;
  },

  async upsert(
    date: string,
    entries: Omit<DailyWorkPlanTeamEntry, "id">[],
    createdBy: string,
    absences: WorkPlanAbsence[] = [],
  ) {
    const supabase = createSupabaseBrowserClient();
    const assignedPersonnel = entries.flatMap((entry) => [entry.leaderPersonnelId, ...entry.memberPersonnelIds]).filter(Boolean);
    const assignedSet = new Set(assignedPersonnel);
    if (assignedSet.size !== assignedPersonnel.length) throw new Error("Aynı personel birden fazla ekipte yer alamaz.");
    if (new Set(entries.map((entry) => entry.vehicleId).filter(Boolean)).size !== entries.filter((entry) => entry.vehicleId).length) {
      throw new Error("Aynı araç birden fazla ekipte kullanılamaz.");
    }
    if (new Set(absences.map((absence) => absence.personnelId)).size !== absences.length) throw new Error("Aynı personel devamsızlık listesine iki kez eklenemez.");
    if (absences.some((absence) => assignedSet.has(absence.personnelId))) throw new Error("Personel aynı planda hem ekipte hem izinli/raporlu olamaz.");

    for (const entry of entries) {
      if (!entry.leaderPersonnelId) throw new Error("Her ekip için ekip başı seçilmelidir.");
      if (!entry.vehicleId) throw new Error("Her ekip için araç seçilmelidir.");
      if (!entry.teamType.trim()) throw new Error("Ekip türü/adı zorunludur.");
      if (entry.projectName.trim().length < 2) throw new Error("Proje adı en az 2 karakter olmalıdır.");
    }

    const uniquePersonnelIds = [...new Set([...assignedPersonnel, ...absences.map((absence) => absence.personnelId)])] as string[];
    const uniqueVehicleIds = [...new Set(entries.map((entry) => entry.vehicleId).filter((id): id is string => Boolean(id)))];
    const [{ data: allPeople, error: allPeopleError }, { data: allVehicles, error: allVehiclesError }] = await Promise.all([
      supabase.from("personnel").select("id,full_name,phone,job_title").in("id", uniquePersonnelIds),
      supabase.from("vehicles").select("id,plate").in("id", uniqueVehicleIds),
    ]);
    if (allPeopleError) throw databaseError("Personel bilgileri okunamadı", allPeopleError);
    if (allVehiclesError) throw databaseError("Araç bilgileri okunamadı", allVehiclesError);
    if ((allPeople ?? []).length !== uniquePersonnelIds.length) throw new Error("Seçilen personellerden biri artık mevcut değil. Sayfayı yenileyip tekrar seçim yapın.");
    if ((allVehicles ?? []).length !== uniqueVehicleIds.length) throw new Error("Seçilen araçlardan biri artık mevcut değil. Sayfayı yenileyip tekrar seçim yapın.");
    for (const entry of entries) {
      const leader = allPeople?.find((person: any) => person.id === entry.leaderPersonnelId);
      if (!leader?.phone || leader.phone.trim().length < 7) {
        throw new Error(`${leader?.full_name || "Seçilen ekip başı"} için personel kartında geçerli bir telefon numarası bulunmalıdır.`);
      }
    }

    const { data: existing, error: findError } = await supabase.from("daily_work_plans").select("id").eq("plan_date", date).maybeSingle();
    if (findError) throw databaseError("Plan kaydı kontrol edilemedi", findError);
    let planId = existing?.id;
    if (!planId) {
      const { data, error } = await supabase.from("daily_work_plans")
        .insert({ plan_date: date, created_by: createdBy, updated_by: createdBy }).select("id").single();
      if (error) throw databaseError("Günlük plan oluşturulamadı", error);
      planId = data.id;
    } else {
      const { error } = await supabase.from("daily_work_plans").update({ updated_by: createdBy }).eq("id", planId);
      if (error) throw databaseError("Günlük plan güncellenemedi", error);
      const { error: teamDeleteError } = await supabase.from("daily_work_plan_teams").delete().eq("plan_id", planId);
      if (teamDeleteError) throw databaseError("Eski ekip kayıtları yenilenemedi", teamDeleteError);
      const { error: absenceDeleteError } = await supabase.from("daily_work_plan_absences").delete().eq("work_plan_id", planId);
      if (absenceDeleteError) throw databaseError("İzinli/raporlu kayıtları yenilenemedi", absenceDeleteError);
    }

    for (let index = 0; index < entries.length; index++) {
      const entry = entries[index];
      const personnelIds = [entry.leaderPersonnelId!, ...entry.memberPersonnelIds];
      const people = allPeople?.filter((person: any) => personnelIds.includes(person.id));
      const vehicle = allVehicles?.find((item: any) => item.id === entry.vehicleId);
      const leader = people?.find((person: any) => person.id === entry.leaderPersonnelId);
      if (!leader || !vehicle) throw new Error(`${index + 1}. ekipte seçilen personel veya araç artık mevcut değil.`);
      const { data: team, error } = await supabase.from("daily_work_plan_teams").insert({
        plan_id: planId, sort_order: index,
        project_code: entry.projectCode.trim() || "-",
        project_name: entry.projectName.trim(),
        team_type: entry.teamType.trim(), vehicle_plate: vehicle!.plate,
        chief_personnel_id: leader.id, chief_name: leader.full_name, chief_phone: leader.phone,
      }).select("id").single();
      if (error) throw databaseError(`${index + 1}. ekip kaydedilemedi`, error);
      const orderedPeople = [leader, ...entry.memberPersonnelIds.map((id) => people?.find((person: any) => person.id === id)).filter(Boolean)];
      const { error: memberError } = await supabase.from("daily_work_plan_team_members").insert(
        orderedPeople.map((person: any, memberIndex: number) => ({
          team_id: team.id, sort_order: memberIndex, personnel_id: person.id, full_name: person.full_name,
          phone: memberIndex === 0 ? person.phone : null, is_chief: memberIndex === 0, job_title: person.job_title,
        })),
      );
      if (memberError) throw databaseError(`${index + 1}. ekibin personelleri kaydedilemedi`, memberError);
    }

    if (absences.length) {
      const { error } = await supabase.from("daily_work_plan_absences").insert(absences.map((absence) => ({
        work_plan_id: planId, personnel_id: absence.personnelId, full_name: absence.fullName, status: absence.status,
      })));
      if (error) throw databaseError("İzinli/raporlu personeller kaydedilemedi", error);
    }
    const result = await workPlansService.getByDate(date);
    if (!result) throw new Error("Plan kaydedilemedi.");
    return result;
  },

  /** Yalnız bugün ve sonrası için tek plan silinebilir; geçmiş planlar ay bazında kaldırılır. */
  async remove(id: string, planDate?: string) {
    if (planDate && planDate < istanbulToday()) {
      throw new Error("Geçmiş tarihli planlar tek tek silinemez. Tamamlanmış ayı toplu silmeyi kullanın.");
    }
    const { error } = await createSupabaseBrowserClient().from("daily_work_plans").delete().eq("id", id);
    if (error) throw databaseError("İş planı silinemedi", error);
  },

  /** Kayıt bulunan ay listesi; silme öncesi kaç planın etkileneceğini gösterir. */
  async listMonths(): Promise<WorkPlanMonth[]> {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.rpc("get_work_plan_months");
    if (!error) {
      return ((data ?? []) as any[]).map((row) => ({
        year: Number(row.year), month: Number(row.month),
        planCount: Number(row.plan_count ?? 0),
        firstDate: row.first_date, lastDate: row.last_date,
        isClosed: row.is_closed === true,
      }));
    }
    if (!isMissingSchemaError(error)) throw databaseError("Plan ayları okunamadı", error);

    const fallback = await supabase.from("daily_work_plans").select("plan_date").order("plan_date", { ascending: false });
    if (fallback.error) throw databaseError("Plan ayları okunamadı", fallback.error);
    const today = istanbulToday();
    const currentMonthStart = `${today.slice(0, 7)}-01`;
    const buckets = new Map<string, { year: number; month: number; planCount: number; firstDate: string; lastDate: string }>();
    for (const row of fallback.data ?? []) {
      const date = String((row as any).plan_date);
      const key = date.slice(0, 7);
      const existing = buckets.get(key);
      if (existing) {
        existing.planCount += 1;
        existing.firstDate = date < existing.firstDate ? date : existing.firstDate;
        existing.lastDate = date > existing.lastDate ? date : existing.lastDate;
      } else {
        buckets.set(key, { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)), planCount: 1, firstDate: date, lastDate: date });
      }
    }
    return [...buckets.values()]
      .map((bucket) => ({ ...bucket, isClosed: bucket.lastDate < currentMonthStart }))
      .sort((a, b) => b.year - a.year || b.month - a.month);
  },

  /**
   * Tamamlanmış bir aya ait tüm planları tek işlemde siler.
   * Geri alınamaz; arayüzde onay diyaloğu zorunludur.
   */
  async removeMonth(year: number, month: number): Promise<number> {
    const { data, error } = await createSupabaseBrowserClient()
      .rpc("delete_work_plans_for_month", { p_year: year, p_month: month });
    if (error) {
      if (isMissingSchemaError(error)) throw new Error("Ay bazlı silme için Aşama 5 migration'ı uygulanmalıdır.");
      throw databaseError("Ay bazlı iş planı silme başarısız", error);
    }
    return Number(data ?? 0);
  },

  /** Ekip türü ve araç plakası önerileri (autocomplete). */
  async suggestions(): Promise<WorkPlanSuggestions> {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.rpc("get_work_plan_suggestions");
    if (!error && data) {
      return {
        teamTypes: (data.team_types ?? []) as string[],
        vehiclePlates: (data.vehicle_plates ?? []) as string[],
      };
    }
    if (error && !isMissingSchemaError(error)) throw databaseError("Öneriler okunamadı", error);

    const [teams, vehicles] = await Promise.all([
      supabase.from("daily_work_plan_teams").select("team_type").limit(500),
      supabase.from("vehicles").select("plate").order("plate"),
    ]);
    const teamTypes = [...new Set((teams.data ?? []).map((row: any) => String(row.team_type ?? "").trim()).filter((value) => value.length > 1))];
    const vehiclePlates = [...new Set((vehicles.data ?? []).map((row: any) => String(row.plate ?? "").trim()).filter(Boolean))];
    return { teamTypes, vehiclePlates };
  },

  async listDrafts(): Promise<WorkPlanDraft[]> {
    const { data, error } = await createSupabaseBrowserClient()
      .from("daily_work_plan_drafts").select("*").order("updated_at", { ascending: false }).limit(30);
    if (error) { if (isMissingSchemaError(error)) return []; throw databaseError("Taslaklar okunamadı", error); }
    return (data ?? []).map(mapDraft);
  },

  /** Taslağı kaydeder; aynı taslak güncelleniyorsa id gönderilir (upsert davranışı). */
  async saveDraft(input: {
    id?: string | null; title: string; planDate: string; notes: string | null;
    teams: unknown[]; absences: unknown[];
  }): Promise<WorkPlanDraft> {
    const supabase = createSupabaseBrowserClient();
    const { data: user, error: userError } = await supabase.auth.getUser();
    if (userError) throw userError;
    const payload = {
      title: input.title.trim() || `Taslak · ${input.planDate}`,
      plan_date: input.planDate,
      notes: input.notes,
      teams: input.teams,
      absences: input.absences,
      created_by: user.user?.id,
    };
    const query = input.id
      ? supabase.from("daily_work_plan_drafts").update(payload).eq("id", input.id).select().single()
      : supabase.from("daily_work_plan_drafts").insert(payload).select().single();
    const { data, error } = await query;
    if (error) {
      if (isMissingSchemaError(error)) throw new Error("Taslak kaydı için Aşama 5 migration'ı uygulanmalıdır.");
      throw databaseError("Taslak kaydedilemedi", error);
    }
    return mapDraft(data);
  },

  async removeDraft(id: string): Promise<void> {
    const { error } = await createSupabaseBrowserClient().from("daily_work_plan_drafts").delete().eq("id", id);
    if (error) throw databaseError("Taslak silinemedi", error);
  },
};
