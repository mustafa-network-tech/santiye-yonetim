import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import type {
  ProductionDefinition,
  ProductionEntry,
  ProductionSaveJob,
} from "@/types/phase3";

function normalizeEntries(rows: any[]): ProductionEntry[] {
  return rows.map((entry) => ({
    ...entry,
    jobs: [...(entry.production_jobs ?? [])]
      .sort((a, b) => a.sort_order - b.sort_order)
      .map((job) => ({
        ...job,
        items: [...(job.production_items ?? [])].sort(
          (a, b) => a.sort_order - b.sort_order
        ),
      })),
  })) as ProductionEntry[];
}

export const productionsService = {
  async listDefinitions(): Promise<ProductionDefinition[]> {
    const { data, error } = await createSupabaseBrowserClient()
      .from("production_item_definitions")
      .select("*")
      .order("name");
    if (error) throw error;
    return (data ?? []) as ProductionDefinition[];
  },

  async saveDefinition(input: {
    id?: string;
    name: string;
    unit: string;
    is_active: boolean;
  }): Promise<ProductionDefinition> {
    const supabase = createSupabaseBrowserClient();
    const payload = {
      name: input.name.trim(),
      unit: input.unit.trim().toLocaleUpperCase("tr-TR"),
      is_active: input.is_active,
    };
    const query = input.id
      ? supabase
          .from("production_item_definitions")
          .update(payload)
          .eq("id", input.id)
      : supabase.from("production_item_definitions").insert(payload);
    const { data, error } = await query.select("*").single();
    if (error) throw error;
    return data as ProductionDefinition;
  },

  async listEntries(from: string, to: string): Promise<ProductionEntry[]> {
    const { data, error } = await createSupabaseBrowserClient()
      .from("production_entries")
      .select("*,production_jobs(*,production_items(*))")
      .gte("work_date", from)
      .lte("work_date", to)
      .order("work_date", { ascending: false });
    if (error) throw error;
    return normalizeEntries(data ?? []);
  },

  async saveEntry(input: {
    entry_id?: string | null;
    work_date: string;
    leader_id: string;
    leader_name: string;
    work_plan_id: string | null;
    jobs: ProductionSaveJob[];
  }): Promise<string> {
    const { data, error } = await createSupabaseBrowserClient().rpc(
      "save_production_entry",
      {
        p_entry_id: input.entry_id ?? null,
        p_work_date: input.work_date,
        p_team_leader_personnel_id: input.leader_id,
        p_team_leader_name: input.leader_name,
        p_source_work_plan_id: input.work_plan_id,
        p_jobs: input.jobs,
      }
    );
    if (error) throw error;
    return data as string;
  },

  async remove(id: string): Promise<void> {
    const { error } = await createSupabaseBrowserClient().rpc(
      "delete_production_entry",
      { p_entry_id: id }
    );
    if (error) throw error;
  },
};
