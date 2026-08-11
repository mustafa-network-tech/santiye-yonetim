import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { DailyWorkPlan, DailyWorkPlanTeamEntry, WorkPlanAbsence } from "@/types/domain";

type SupabaseErrorLike = { message?: string; details?: string; hint?: string; code?: string };

function databaseError(context: string, error: SupabaseErrorLike): Error {
  const detail = error.details || error.hint || error.message || error.code || "Bilinmeyen veritabanı hatası";
  return new Error(`${context}: ${detail}`);
}

const selection = "*,daily_work_plan_teams(*,daily_work_plan_team_members(*)),daily_work_plan_absences(*)";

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
        vehicleId: entry.vehicle_id,
        projectId: null,
        projectFreeText: entry.project_name,
        projectName: entry.project_name,
        projectCode: entry.project_code === "-" ? "" : entry.project_code,
        location: entry.work_location ?? "",
        taskDescription: entry.work_description ?? entry.team_type,
        notes: entry.notes,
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
        plan_id: planId, sort_order: index, project_id: null, vehicle_id: entry.vehicleId,
        project_code: entry.projectCode.trim() || "-",
        project_name: entry.projectName.trim(),
        team_type: entry.teamType.trim(), vehicle_plate: vehicle!.plate,
        work_location: entry.location || null, work_description: entry.taskDescription || null, notes: entry.notes,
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

  async remove(id: string) {
    const { error } = await createSupabaseBrowserClient().from("daily_work_plans").delete().eq("id", id);
    if (error) throw databaseError("İş planı silinemedi", error);
  },
};
