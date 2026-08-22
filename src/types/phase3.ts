import type { UserRole } from "@/types/auth";

export type ProductionDefinition = {
  id: string;
  name: string;
  unit: string;
  is_active: boolean;
  created_at: string;
  updated_at: string;
};

export type ProductionItem = {
  id: string;
  production_item_definition_id: string | null;
  item_name_snapshot: string;
  quantity: number;
  unit_snapshot: string;
  sort_order: number;
};

export type ProductionJob = {
  id: string;
  project_id: string | null;
  project_name_snapshot: string;
  project_code_snapshot: string | null;
  source: "work_plan" | "manual";
  sort_order: number;
  items: ProductionItem[];
};

export type ProductionEntry = {
  id: string;
  work_date: string;
  team_leader_personnel_id: string;
  team_leader_name_snapshot: string;
  source_work_plan_id: string | null;
  created_at: string;
  updated_at: string;
  jobs: ProductionJob[];
};

export type ProductionSaveJob = {
  project_id: string | null;
  project_name: string;
  project_code: string;
  source: "work_plan" | "manual";
  sort_order: number;
  items: Array<{ definition_id: string; quantity: number; sort_order: number }>;
};

export type NoteRecipientUser = {
  id: string;
  full_name: string | null;
  email: string | null;
  role: UserRole | "site_chief" | "company_manager" | "pending";
};

export type SharedNoteRecipient = {
  user_id: string;
  full_name: string;
  reminder_read_at: string | null;
  target_read_at: string | null;
};

export type SharedNote = {
  id: string;
  title: string;
  content: string;
  target_at: string | null;
  reminder_at: string | null;
  created_by: string | null;
  created_at: string;
  updated_at: string;
  author_name: string;
  recipients: SharedNoteRecipient[];
  current_user_reminder_read_at: string | null;
  current_user_target_read_at: string | null;
};

export type DueNoteNotification = {
  note_id: string;
  title: string;
  target_at: string | null;
  reminder_at: string;
  author_name: string;
  event_type: "reminder" | "target";
  due_at: string;
};

export type SearchResult = {
  id: string;
  kind: "project" | "personnel" | "work_plan";
  title: string;
  subtitle: string;
  href: string;
};

export type SearchScopes = {
  projects: boolean;
  personnel: boolean;
  workPlans: boolean;
};
