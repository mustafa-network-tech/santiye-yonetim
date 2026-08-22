import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type { SearchResult, SearchScopes } from "@/types/phase3";

type ProjectRow = {
  id: string;
  project_code: string;
  name: string;
  location: string;
  status: string;
  is_archived: boolean;
};

type PersonnelRow = {
  id: string;
  full_name: string;
  phone: string | null;
  job_title: string | null;
  is_active: boolean;
};

// Yetkisi olmayan kapsam hiç sorgulanmaz; Supabase yanıt biçimi korunur.
function emptyResult<T>() {
  return Promise.resolve({ data: [] as T[], error: null });
}

// Gömülü ilişki Supabase tiplerinde tek nesne ya da dizi olarak gelebilir.
function planDateOf(relation: { plan_date: string } | { plan_date: string }[] | null) {
  if (!relation) return "";
  return (Array.isArray(relation) ? relation[0]?.plan_date : relation.plan_date) ?? "";
}

function safeTerm(value: string) {
  return value.trim().replace(/[%_,()]/g, " ");
}

type PlanTeamRow = {
  id: string;
  project_code: string;
  project_name: string;
  team_type: string;
  daily_work_plans: { plan_date: string } | null;
};

export const searchService = {
  async search(query: string, scopes: SearchScopes): Promise<SearchResult[]> {
    const term = safeTerm(query);
    if (term.length < 2) return [];
    const supabase = createSupabaseBrowserClient();
    const [projects, personnel, plans] = await Promise.all([
      scopes.projects
        ? supabase
            .from("projects")
            .select("id,project_code,name,location,status,is_archived")
            .or(`project_code.ilike.%${term}%,name.ilike.%${term}%,location.ilike.%${term}%`)
            .limit(20)
        : emptyResult<ProjectRow>(),
      scopes.personnel
        ? supabase
            .from("personnel")
            .select("id,full_name,phone,job_title,is_active")
            .or(`full_name.ilike.%${term}%,phone.ilike.%${term}%,job_title.ilike.%${term}%`)
            .limit(20)
        : emptyResult<PersonnelRow>(),
      scopes.workPlans
        ? supabase
            .from("daily_work_plan_teams")
            .select("id,plan_id,project_code,project_name,team_type,daily_work_plans!inner(plan_date)")
            .or(`project_code.ilike.%${term}%,project_name.ilike.%${term}%,team_type.ilike.%${term}%`)
            .limit(20)
        : emptyResult<PlanTeamRow>(),
    ]);
    const error = projects.error || personnel.error || plans.error;
    if (error) throw error;

    return [
      ...(projects.data ?? []).map((row): SearchResult => ({
        id: row.id,
        kind: "project",
        title: `${row.project_code} · ${row.name}`,
        subtitle: `${row.location} · ${row.is_archived ? "Arşiv" : row.status}`,
        href: `/projeler/${row.id}`,
      })),
      ...(personnel.data ?? []).map((row): SearchResult => ({
        id: row.id,
        kind: "personnel",
        title: row.full_name,
        subtitle: `${row.job_title || "Görev belirtilmemiş"} · ${row.is_active ? "Aktif" : "Pasif"}`,
        href: `/personel?q=${encodeURIComponent(row.full_name)}`,
      })),
      ...(plans.data ?? []).map((row): SearchResult => {
        const planDate = planDateOf(row.daily_work_plans);
        return {
          id: row.id,
          kind: "work_plan",
          title: `${row.project_code} · ${row.project_name}`,
          subtitle: `${planDate} · ${row.team_type}`,
          href: `/gunluk-is-plani?date=${planDate}`,
        };
      }),
    ];
  },
};
