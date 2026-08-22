import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { isMissingSchemaError } from "@/lib/supabase/errors";
import { Vehicle } from "@/types/domain";
import { VehicleDocumentAlert, VehicleDocumentType, VehicleEquipmentItem, VehicleFuelLog } from "@/types/phase5";

function map(row: any): Vehicle { return { id: row.id, plate: row.plate, brand: row.brand, model: row.model, year: 0, vehicleType: "diger", isActive: true, assignedTeamId: null, mileage: Number(row.current_km), lastMaintenanceDate: null, nextMaintenanceMileage: null, inspectionDate: row.inspection_date, insuranceDate: row.insurance_date, note: row.notes, createdAt: row.created_at, updatedAt: row.updated_at, assignedPersonnelId: row.assigned_personnel_id ?? null }; }
function db(input: Partial<Vehicle>) { const out: Record<string, unknown> = {}; if (input.plate !== undefined) out.plate = input.plate; if (input.brand !== undefined) out.brand = input.brand; if (input.model !== undefined) out.model = input.model; if (input.mileage !== undefined) out.current_km = input.mileage; if (input.inspectionDate !== undefined) out.inspection_date = input.inspectionDate; if (input.insuranceDate !== undefined) out.insurance_date = input.insuranceDate; if (input.note !== undefined) out.notes = input.note; return out; }
function mapFuelLog(row: any): VehicleFuelLog {
  return {
    id: row.id, vehicleId: row.vehicle_id, fuelDate: row.fuel_date,
    odometerKm: Number(row.odometer_km), liters: Number(row.liters),
    totalAmount: row.total_amount === null || row.total_amount === undefined ? null : Number(row.total_amount),
    notes: row.notes ?? null, createdAt: row.created_at,
  };
}

/** Muayene/sigorta uyarısı: kalan gün sayısı eşiğin altında olanlar, en acil önce. */
function buildAlertsFromVehicles(vehicles: Vehicle[], withinDays: number): VehicleDocumentAlert[] {
  const today = new Date();
  today.setHours(12, 0, 0, 0);
  const alerts: VehicleDocumentAlert[] = [];
  for (const vehicle of vehicles) {
    const documents: Array<[VehicleDocumentType, string | null]> = [
      ["inspection", vehicle.inspectionDate],
      ["insurance", vehicle.insuranceDate],
    ];
    for (const [documentType, dueDate] of documents) {
      if (!dueDate) continue;
      const due = new Date(`${dueDate.slice(0, 10)}T12:00:00`);
      if (Number.isNaN(due.getTime())) continue;
      const daysLeft = Math.round((due.getTime() - today.getTime()) / 86_400_000);
      if (daysLeft > withinDays) continue;
      alerts.push({ vehicleId: vehicle.id, plate: vehicle.plate, documentType, dueDate, daysLeft });
    }
  }
  return alerts.sort((a, b) => a.daysLeft - b.daysLeft || a.plate.localeCompare(b.plate, "tr-TR"));
}

export const vehiclesService = {
  async list() { const { data, error } = await createSupabaseBrowserClient().from("vehicles").select("*").order("plate"); if (error) throw error; return (data ?? []).map(map); },
  async create(input: Omit<Vehicle, "id" | "createdAt" | "updatedAt">) { const s = createSupabaseBrowserClient(); const { data: u, error: ue } = await s.auth.getUser(); if (ue) throw ue; const { data, error } = await s.from("vehicles").insert({ ...db(input), created_by: u.user?.id, updated_by: u.user?.id }).select().single(); if (error) throw error; return map(data); },
  async update(id: string, input: Partial<Vehicle>) { const s = createSupabaseBrowserClient(); const { data: u, error: ue } = await s.auth.getUser(); if (ue) throw ue; const { data, error } = await s.from("vehicles").update({ ...db(input), updated_by: u.user?.id }).eq("id", id).select().single(); if (error) throw error; return map(data); },
  async remove(id: string): Promise<void> { const { error } = await createSupabaseBrowserClient().from("vehicles").delete().eq("id", id); if (error) throw error; },

  /** Araca personel atar; null gönderilirse atama kaldırılır. Kayıt silinmez. */
  async assignPersonnel(vehicleId: string, personnelId: string | null): Promise<void> {
    const { error } = await createSupabaseBrowserClient()
      .rpc("assign_vehicle_personnel", { p_vehicle_id: vehicleId, p_personnel_id: personnelId });
    if (error) {
      if (isMissingSchemaError(error)) throw new Error("Araç personel ataması için Aşama 5 migration'ı uygulanmalıdır.");
      throw error;
    }
  },

  async listFuelLogs(vehicleId: string): Promise<VehicleFuelLog[]> {
    const { data, error } = await createSupabaseBrowserClient()
      .from("vehicle_fuel_logs").select("*").eq("vehicle_id", vehicleId)
      .order("fuel_date", { ascending: false }).order("created_at", { ascending: false });
    if (error) { if (isMissingSchemaError(error)) return []; throw error; }
    return (data ?? []).map(mapFuelLog);
  },

  /** Yakıt kaydı ekler; RPC aynı işlemde aracın kilometresini de yükseltir. */
  async recordFuelPurchase(input: {
    vehicleId: string; fuelDate: string; odometerKm: number; liters: number;
    totalAmount: number | null; notes: string | null;
  }): Promise<void> {
    const { error } = await createSupabaseBrowserClient().rpc("record_vehicle_fuel_purchase", {
      p_vehicle_id: input.vehicleId,
      p_fuel_date: input.fuelDate,
      p_odometer_km: input.odometerKm,
      p_liters: input.liters,
      p_total_amount: input.totalAmount,
      p_notes: input.notes,
    });
    if (error) {
      if (isMissingSchemaError(error)) throw new Error("Yakıt kaydı için Aşama 5 migration'ı uygulanmalıdır.");
      throw error;
    }
  },

  /**
   * Muayene ve sigorta uyarıları. RPC yoksa mevcut araç listesinden hesaplanır,
   * böylece migration uygulanmadan da uyarılar görünür.
   */
  async listDocumentAlerts(withinDays = 15): Promise<VehicleDocumentAlert[]> {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase.rpc("get_vehicle_document_alerts", { p_within_days: withinDays });
    if (!error) {
      return ((data ?? []) as any[]).map((row) => ({
        vehicleId: row.vehicle_id, plate: row.plate,
        documentType: row.document_type as VehicleDocumentType,
        dueDate: row.due_date, daysLeft: Number(row.days_left),
      }));
    }
    if (!isMissingSchemaError(error)) throw error;
    return buildAlertsFromVehicles(await vehiclesService.list(), withinDays);
  },

  /** Bir araca zimmetlenmiş ekipman kalemleri. */
  async listEquipment(vehicleId: string): Promise<VehicleEquipmentItem[]> {
    const supabase = createSupabaseBrowserClient();
    const { data, error } = await supabase
      .from("inventory_custody_balances")
      .select("id,material_id,quantity,inventory_materials(material_code,material_name)")
      .eq("holder_type", "vehicle").eq("holder_id", vehicleId);
    if (error) { if (isMissingSchemaError(error)) return []; throw error; }
    return (data ?? [])
      .map((row: any) => ({
        balanceId: row.id,
        materialId: row.material_id,
        materialCode: row.inventory_materials?.material_code ?? null,
        materialName: row.inventory_materials?.material_name ?? "-",
        quantity: Number(row.quantity),
      }))
      .sort((a, b) => a.materialName.localeCompare(b.materialName, "tr-TR"));
  },
};

export { buildAlertsFromVehicles };
