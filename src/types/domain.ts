// Operasyonel domain modelleri.

import type { ProjectTypeKey } from "@/types/phase4";

export type ProjectCategory = "BF" | "GF" | "BGFD" | "Kurumsal" | "Diger";

export const PROJECT_CATEGORY_LABELS: Record<ProjectCategory, string> = {
  BF: "BF",
  GF: "GF",
  BGFD: "BGFD",
  Kurumsal: "Kurumsal",
  Diger: "Diğer",
};

export type ProjectStatus =
  | "waiting"
  | "in_progress"
  | "excavation_permit_pending"
  | "priority"
  | "delayed"
  | "completed";

export const PROJECT_STATUS_LABELS: Record<ProjectStatus, string> = {
  waiting: "Bekliyor",
  in_progress: "Devam Ediyor",
  excavation_permit_pending: "Kazı İzni Bekliyor",
  priority: "Öncelikli",
  delayed: "Gecikmiş",
  completed: "Tamamlandı",
};

export type ProjectPriority = "low" | "normal" | "high" | "urgent";

export const PROJECT_PRIORITY_LABELS: Record<ProjectPriority, string> = {
  low: "Düşük",
  normal: "Normal",
  high: "Yüksek",
  urgent: "Acil",
};

export interface Project {
  id: string;
  projectCode: string;
  projectName: string;
  location: string;
  category: ProjectCategory;
  projectType: string;
  status: ProjectStatus;
  priority: ProjectPriority;
  teamId: string | null;
  teamLeader: string | null;
  startDate: string | null;
  targetDate: string | null;
  completedDate: string | null;
  notes: string | null;
  // Teknik durum alanları
  hasEk: boolean;
  hasObk: boolean;
  obkPulled: boolean;
  cablePulled: boolean;
  hasExcavation: boolean;
  excavationDone: boolean;
  isArchived: boolean;
  isCancelled?: boolean;
  cancellationReason?: string | null;
  cancelledAt?: string | null;
  createdAt: string;
  updatedAt: string;
  // Aşama 4 takip alanları — mevcut çağrı noktalarını bozmamak için opsiyonel.
  projectTypeKey?: ProjectTypeKey;
  progressPercent?: number;
  sheetCount?: number | null;
  hpCount?: number | null;
  isSingleSheet?: boolean;
  projectDate?: string | null;
  priorityOrder?: number | null;
  completedByName?: string | null;
  currentTeamLeaderName?: string | null;
}

export interface Personnel {
  id: string;
  tcIdentityNumber: string | null;
  firstName: string;
  lastName: string;
  phone: string;
  position: string;
  teamId: string | null;
  isTeamLeader: boolean;
  hireDate: string;
  terminationDate: string | null;
  isActive: boolean;
  annualLeaveEntitlement: number;
  leaveUsed: number;
  monthlySalary: number;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export type TeamType = "kazi" | "fiber" | "kablo" | "aktivasyon" | "genel" | "diger";

export const TEAM_TYPE_LABELS: Record<TeamType, string> = {
  kazi: "Kazı",
  fiber: "Fiber",
  kablo: "Kablo",
  aktivasyon: "Aktivasyon",
  genel: "Genel",
  diger: "Diğer",
};

export interface Team {
  id: string;
  name: string;
  leaderId: string | null;
  phone: string | null;
  teamType: TeamType;
  vehicleId: string | null;
  isActive: boolean;
  memberIds: string[];
  createdAt: string;
  updatedAt: string;
}

export interface DailyWorkPlanTeamEntry {
  id: string;
  teamId: string;
  leaderPersonnelId: string | null;
  memberPersonnelIds: string[];
  teamType: string;
  vehicleId: string | null;
  projectName: string;
  projectCode: string;
  memberSnapshots?: Array<{ personnelId: string | null; fullName: string; phone: string | null; jobTitle: string; isChief: boolean }>;
  vehiclePlateSnapshot?: string;
}

export interface DailyWorkPlan {
  id: string;
  date: string; // YYYY-MM-DD
  entries: DailyWorkPlanTeamEntry[];
  absences: WorkPlanAbsence[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
}

export interface WorkPlanAbsence { personnelId:string; fullName:string; status:"leave"|"sick_report"; }

export type AttendanceStatus = "worked" | "absent" | "leave" | "report" | "week_off";

export const ATTENDANCE_STATUS_SYMBOLS: Record<AttendanceStatus, string> = {
  worked: "✓",
  absent: "✕",
  leave: "O",
  report: "—",
  week_off: "HT",
};

export const ATTENDANCE_STATUS_LABELS: Record<AttendanceStatus, string> = {
  worked: "Çalıştı",
  absent: "Gelmedi",
  leave: "İzinli",
  report: "Raporlu / Diğer",
  week_off: "Hafta Tatili",
};

export interface AttendanceRecord {
  id: string;
  personnelId: string;
  date: string; // YYYY-MM-DD
  status: AttendanceStatus;
  updatedBy: string;
  updatedAt: string;
}

export type VehicleType = "kamyonet" | "kamyon" | "vinc" | "binek" | "diger";

export const VEHICLE_TYPE_LABELS: Record<VehicleType, string> = {
  kamyonet: "Kamyonet",
  kamyon: "Kamyon",
  vinc: "Vinç",
  binek: "Binek",
  diger: "Diğer",
};

export interface Vehicle {
  id: string;
  plate: string;
  brand: string;
  model: string;
  year: number;
  vehicleType: VehicleType;
  isActive: boolean;
  assignedTeamId: string | null;
  mileage: number;
  lastMaintenanceDate: string | null;
  nextMaintenanceMileage: number | null;
  inspectionDate: string | null; // muayene
  insuranceDate: string | null; // sigorta
  note: string | null;
  createdAt: string;
  updatedAt: string;
  // Aşama 5: araca atanan personel. Migration uygulanmadıysa null kalır.
  assignedPersonnelId?: string | null;
}

export type MaterialUnit = "adet" | "metre" | "paket" | "kutu" | "kg" | "rulo" | "diger";

export const MATERIAL_UNIT_LABELS: Record<MaterialUnit, string> = {
  adet: "Adet",
  metre: "Metre",
  paket: "Paket",
  kutu: "Kutu",
  kg: "Kg",
  rulo: "Rulo",
  diger: "Diğer",
};

export interface Material {
  id: string;
  materialCode: string;
  materialName: string;
  category: string;
  unit: MaterialUnit;
  stockQuantity: number;
  minimumStock: number;
  warehouseLocation: string | null;
  notes: string | null;
  createdAt: string;
  updatedAt: string;
  // Aşama 5: 'stock' saha sarfı, 'equipment' zimmetlenen ekipman.
  materialCategory?: "stock" | "equipment";
}

export type StockMovementType = "in" | "out" | "adjustment";

export interface StockMovement {
  id: string;
  materialId: string;
  type: StockMovementType;
  quantity: number;
  previousQuantity: number;
  newQuantity: number;
  description: string | null;
  userId: string;
  date: string;
}

export type AssignmentStatus = "assigned" | "returned" | "lost" | "damaged";

export const ASSIGNMENT_STATUS_LABELS: Record<AssignmentStatus, string> = {
  assigned: "Zimmetli",
  returned: "İade Edildi",
  lost: "Kayıp",
  damaged: "Hasarlı",
};

export interface Assignment {
  id: string;
  materialId: string;
  personnelId: string | null;
  teamId: string | null;
  /** Aşama 5: araç zimmeti. */
  vehicleId?: string | null;
  quantity: number;
  assignedDate: string;
  returnedDate: string | null;
  status: AssignmentStatus;
  conditionOnAssignment: string | null;
  conditionOnReturn: string | null;
  note: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface ActivityLog {
  id: string;
  userId: string;
  action: string;
  entityType: string;
  entityId: string;
  details: string | null;
  createdAt: string;
}
