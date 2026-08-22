// Aşama 4 — proje takip sistemi tipleri, etiketleri ve tür eşleme katmanı.
// Veritabanı satırları snake_case olarak taşınır (bkz. types/phase3.ts deseni).

// ---------------------------------------------------------------------------
// Proje türleri — serbest metin project_type değeri BOZULMAZ.
// Yapılandırılmış tür desteği yalnızca okuma tarafında eşleme ile sağlanır;
// aynı eşleme SQL tarafında public.resolve_project_type_key() içinde yaşar.
// ---------------------------------------------------------------------------
export const PROJECT_TYPE_KEYS = [
  "HP_ODAKLI",
  "KURUMSAL_TTVPN",
  "BGFD",
  "ERISIM_ZORUNLULUK",
  "DIGER",
] as const;

export type ProjectTypeKey = (typeof PROJECT_TYPE_KEYS)[number];

export const PROJECT_TYPE_LABELS: Record<ProjectTypeKey, string> = {
  HP_ODAKLI: "HP Odaklı",
  KURUMSAL_TTVPN: "Kurumsal TTVPN",
  BGFD: "BGFD",
  ERISIM_ZORUNLULUK: "Erişim Zorunluluk",
  DIGER: "Diğer",
};

/** Mevcut serbest metin değerlerinin yapılandırılmış türlere eşlemesi. */
export const PROJECT_TYPE_ALIASES: Record<
  Exclude<ProjectTypeKey, "DIGER">,
  string[]
> = {
  HP_ODAKLI: ["HP_ODAKLI", "HP Odaklı", "HP ODAKLI", "HP Odakli", "BF", "GF", "bf", "gf"],
  KURUMSAL_TTVPN: [
    "KURUMSAL_TTVPN",
    "Kurumsal TTVPN",
    "KURUMSAL TTVPN",
    "Kurumsal",
    "kurumsal",
    "TTVPN",
  ],
  BGFD: ["BGFD", "bgfd", "Bgfd"],
  ERISIM_ZORUNLULUK: [
    "ERISIM_ZORUNLULUK",
    "Erişim Zorunluluk",
    "ERİŞİM ZORUNLULUK",
    "Erisim Zorunluluk",
    "ERISIM ZORUNLULUK",
  ],
};

export const MAPPED_PROJECT_TYPE_VALUES: string[] = Object.values(
  PROJECT_TYPE_ALIASES
).flat();

export function resolveProjectTypeKey(
  projectType: string | null | undefined
): ProjectTypeKey {
  const value = (projectType ?? "").trim();
  if (!value) return "DIGER";
  for (const key of Object.keys(PROJECT_TYPE_ALIASES) as Array<
    Exclude<ProjectTypeKey, "DIGER">
  >) {
    if (PROJECT_TYPE_ALIASES[key].includes(value)) return key;
  }
  return "DIGER";
}

/** Durumu kullanıcı tarafından yönetilen, otomatik trigger'dan muaf türler. */
export function isCorporateStyleProjectType(key: ProjectTypeKey): boolean {
  return key === "KURUMSAL_TTVPN" || key === "ERISIM_ZORUNLULUK";
}

/** Yeni kayıtlarda project_type alanına yazılacak kanonik değer. */
export function canonicalProjectTypeValue(key: ProjectTypeKey): string {
  return key === "DIGER" ? "Diğer" : key;
}

// ---------------------------------------------------------------------------
// Liste filtreleri ve sayfalama
// ---------------------------------------------------------------------------
export const PROJECT_PAGE_SIZE_OPTIONS = [10, 25, 50, 100] as const;
export const DEFAULT_PROJECT_PAGE_SIZE = 25;

export type ProjectArchiveScope = "active" | "archived" | "all";

export const PROJECT_ARCHIVE_SCOPE_LABELS: Record<ProjectArchiveScope, string> = {
  active: "Aktif",
  archived: "Arşiv",
  all: "Tümü",
};

/** all: filtre yok · tracked/untracked: takip ediliyor mu · true/false: sonuç. */
export type TrackingFilter = "all" | "tracked" | "untracked" | "true" | "false";

export const OBK_FILTER_LABELS: Record<TrackingFilter, string> = {
  all: "OBK (tümü)",
  tracked: "OBK takipli",
  untracked: "OBK takipsiz",
  true: "OBK çekildi",
  false: "OBK çekilmedi",
};

export const JOINT_FILTER_LABELS: Record<TrackingFilter, string> = {
  all: "Ek (tümü)",
  tracked: "Ek takipli",
  untracked: "Ek takipsiz",
  true: "Ek yapıldı",
  false: "Ek yapılmadı",
};

export const CABLE_FILTER_LABELS: Record<TrackingFilter, string> = {
  all: "Kablo (tümü)",
  tracked: "Kablo takipli",
  untracked: "Kablo takipsiz",
  true: "Kablo çekildi",
  false: "Kablo çekilmedi",
};

export const EXCAVATION_FILTER_LABELS: Record<TrackingFilter, string> = {
  all: "Kazı (tümü)",
  tracked: "Kazı takipli",
  untracked: "Kazı takipsiz",
  true: "Kazı yapıldı",
  false: "Kazı yapılmadı",
};

export type ProjectAnalysisStage =
  | "not_started"
  | "in_progress"
  | "obk_waiting"
  | "excavation_waiting"
  | "cable_waiting"
  | "completed"
  | "delayed";

export const PROJECT_ANALYSIS_STAGE_LABELS: Record<ProjectAnalysisStage, string> = {
  not_started: "Başlamadı",
  in_progress: "Devam Ediyor",
  obk_waiting: "OBK Bekliyor",
  excavation_waiting: "Kazı Bekliyor",
  cable_waiting: "Kablo Bekliyor",
  completed: "Tamamlandı",
  delayed: "Gecikmiş",
};

export type ProjectSortField =
  | "updated_at"
  | "created_at"
  | "name"
  | "project_code"
  | "status";

export interface ProjectListFilters {
  search?: string;
  status?: string;
  projectTypeKey?: ProjectTypeKey | "all";
  location?: string;
  obkStatus?: TrackingFilter;
  jointStatus?: TrackingFilter;
  cableStatus?: TrackingFilter;
  excavationStatus?: TrackingFilter;
  analysisStage?: ProjectAnalysisStage | "all";
  archiveScope?: ProjectArchiveScope;
  page?: number;
  pageSize?: number;
  sortBy?: ProjectSortField;
  sortOrder?: "asc" | "desc";
}

export interface PaginatedResult<T> {
  data: T[];
  total: number;
  page: number;
  pageSize: number;
  totalPages: number;
}

export interface ProjectTrackingUpdate {
  id: string;
  tracks_obk: boolean;
  obk_pulled: boolean | null;
  joint_done: boolean | null;
  cable_pulled: boolean | null;
  tracks_excavation: boolean;
  excavation_done: boolean | null;
}

// ---------------------------------------------------------------------------
// HP odaklı pafta hiyerarşisi
// ---------------------------------------------------------------------------
export type SheetManualStatus =
  | "not_started"
  | "excavation_permit_waiting"
  | "in_progress"
  | "completed";

export const SHEET_MANUAL_STATUS_LABELS: Record<SheetManualStatus, string> = {
  not_started: "Başlamadı",
  excavation_permit_waiting: "Kazı İzni Bekliyor",
  in_progress: "Devam Ediyor",
  completed: "Tamamlandı",
};

export type SheetProgressStage =
  | "cable"
  | "joint"
  | "obk"
  | "excavation_permit_waiting"
  | "excavation_waiting"
  | "excavation_done"
  | "completed";

export const SHEET_PROGRESS_STAGE_LABELS: Record<SheetProgressStage, string> = {
  cable: "Kablo",
  joint: "Ek",
  obk: "OBK",
  excavation_permit_waiting: "Kazı İzni Bekliyor",
  excavation_waiting: "Kazı Bekliyor",
  excavation_done: "Kazı Yapıldı",
  completed: "Tamamlandı",
};

export interface ProjectSheetCable {
  id: string;
  sheet_id: string;
  fiber_count: number;
  quantity: number;
  created_at: string;
}

export interface ProjectSheetProgress {
  id: string;
  sheet_id: string;
  cable_id: string | null;
  stage: SheetProgressStage;
  quantity: number;
  team_leader_personnel_id: string | null;
  team_leader_name: string;
  progress_date: string;
  notes: string | null;
  created_at: string;
}

export interface ProjectSheet {
  id: string;
  project_id: string;
  name: string;
  sheet_no: string | null;
  address: string | null;
  location: string | null;
  coordinates: string | null;
  notes: string | null;
  hp_count: number | null;
  manual_status: SheetManualStatus;
  tracks_cable: boolean;
  tracks_joint: boolean;
  tracks_obk: boolean;
  tracks_excavation: boolean;
  is_completed: boolean;
  completed_at: string | null;
  completed_by_personnel_id: string | null;
  completed_by_name: string | null;
  current_team_leader_personnel_id: string | null;
  current_team_leader_name: string | null;
  created_at: string;
  updated_at: string;
  cables: ProjectSheetCable[];
  progress: ProjectSheetProgress[];
}

export interface ProjectSheetInput {
  sheet_no: string;
  address?: string | null;
  location?: string | null;
  coordinates?: string | null;
  hp_count?: number | null;
  notes?: string | null;
  tracks_excavation?: boolean;
}

// ---------------------------------------------------------------------------
// BGFD dolap hiyerarşisi
// ---------------------------------------------------------------------------
export const CABINET_TYPES = ["T7", "T9", "T11", "T21", "T23"] as const;
export type CabinetType = (typeof CABINET_TYPES)[number];

/** Aşama sırası: devir kaydı için önceki bütün aşamalar zorunludur. */
export const CABINET_STAGE_ORDER = [
  "cable",
  "excavation_permit_waiting",
  "excavation_waiting",
  "excavation_done",
  "energy_cable",
  "energy",
  "cabinet_installation",
  "joint",
  "transfer",
] as const;

export type CabinetStage = (typeof CABINET_STAGE_ORDER)[number];

export const CABINET_STAGE_LABELS: Record<CabinetStage, string> = {
  cable: "Kablo",
  excavation_permit_waiting: "Kazı İzni Bekliyor",
  excavation_waiting: "Kazı Bekliyor",
  excavation_done: "Kazı Yapıldı",
  energy_cable: "Enerji Kablosu",
  energy: "Enerji",
  cabinet_installation: "Dolap Kurulumu",
  joint: "Ek",
  transfer: "Devir",
};

/** Kazı takibi kapalı dolaplarda atlanacak aşamalar. */
export const CABINET_EXCAVATION_STAGES: CabinetStage[] = [
  "excavation_permit_waiting",
  "excavation_waiting",
  "excavation_done",
];

export function requiredCabinetStages(tracksExcavation: boolean): CabinetStage[] {
  return CABINET_STAGE_ORDER.filter(
    (stage) => tracksExcavation || !CABINET_EXCAVATION_STAGES.includes(stage)
  );
}

export interface ProjectCabinetProgress {
  id: string;
  cabinet_id: string;
  stage: CabinetStage;
  cable_info: string | null;
  energy_cable_info: string | null;
  transfer_info: string | null;
  team_leader_personnel_id: string | null;
  team_leader_name: string;
  progress_date: string;
  notes: string | null;
  created_at: string;
}

export interface ProjectCabinet {
  id: string;
  project_id: string;
  cabinet_type: CabinetType;
  cabinet_no: number;
  sd_code: string;
  name: string;
  location: string | null;
  coordinates: string | null;
  notes: string | null;
  tracks_excavation: boolean;
  is_completed: boolean;
  completed_at: string | null;
  created_at: string;
  progress: ProjectCabinetProgress[];
}
