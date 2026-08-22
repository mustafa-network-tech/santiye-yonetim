// Aşama 5 — puantaj, araç, stok/zimmet ve iş planı eşitliği tipleri.

export interface AttendanceMonthNote {
  year: number;
  month: number;
  notes: string;
  updatedAt: string | null;
}

export interface AttendancePeriod {
  year: number;
  month: number;
  recordCount: number;
  personnelCount: number;
  workedDays: number;
}

export interface VehicleFuelLog {
  id: string;
  vehicleId: string;
  fuelDate: string;
  odometerKm: number;
  liters: number;
  totalAmount: number | null;
  notes: string | null;
  createdAt: string;
}

export type VehicleDocumentType = "inspection" | "insurance";

export const VEHICLE_DOCUMENT_LABELS: Record<VehicleDocumentType, string> = {
  inspection: "Muayene",
  insurance: "Sigorta",
};

export interface VehicleDocumentAlert {
  vehicleId: string;
  plate: string;
  documentType: VehicleDocumentType;
  dueDate: string;
  daysLeft: number;
}

export type MaterialCategory = "stock" | "equipment";

export const MATERIAL_CATEGORY_LABELS: Record<MaterialCategory, string> = {
  stock: "Stok",
  equipment: "Ekipman / Zimmet",
};

export type CustodyHolderType = "warehouse" | "personnel" | "team" | "vehicle";

export const CUSTODY_HOLDER_LABELS: Record<CustodyHolderType, string> = {
  warehouse: "Depo",
  personnel: "Personel",
  team: "Ekip",
  vehicle: "Araç",
};

export interface VehicleEquipmentItem {
  balanceId: string;
  materialId: string;
  materialCode: string | null;
  materialName: string;
  quantity: number;
}

export interface WorkPlanDraft {
  id: string;
  title: string;
  planDate: string;
  notes: string | null;
  teams: unknown[];
  absences: unknown[];
  createdAt: string;
  updatedAt: string;
}

export interface WorkPlanMonth {
  year: number;
  month: number;
  planCount: number;
  firstDate: string;
  lastDate: string;
  isClosed: boolean;
}

export interface WorkPlanSuggestions {
  teamTypes: string[];
  vehiclePlates: string[];
}
