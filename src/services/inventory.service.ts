import { createCloudflareClient } from "@/lib/cloudflare/client";
import { isMissingSchemaError } from "@/lib/cloudflare/errors";
import { Material, MaterialUnit, StockMovement, StockMovementType } from "@/types/domain";
import { MaterialCategory } from "@/types/phase5";

const units: Record<string, MaterialUnit> = { piece: "adet", meter: "metre", kilogram: "kg" };
const dbUnits: Record<string, string> = { adet: "piece", metre: "meter", kg: "kilogram" };

function material(row: any): Material { return { id: row.id, materialCode: row.material_code ?? "", materialName: row.material_name, category: "", unit: units[row.unit] ?? "diger", stockQuantity: Number(row.stock_quantity), minimumStock: 0, warehouseLocation: null, notes: row.notes, createdAt: row.created_at, updatedAt: row.updated_at, materialCategory: (row.material_category as MaterialCategory) ?? "stock" }; }
function movement(row: any): StockMovement { const quantity = Number(row.quantity); const balance = Number(row.balance_after); return { id: row.id, materialId: row.material_id, type: row.movement_type, quantity, previousQuantity: row.movement_type === "in" ? balance - quantity : balance + quantity, newQuantity: balance, description: row.description ?? row.usage_location, userId: row.created_by ?? "", date: row.created_at }; }

export const inventoryService = {
  async listMaterials(category?: MaterialCategory) {
    const rows = await inventoryService.listAllMaterials();
    if (!category) return rows;
    return rows.filter((item) => (item.materialCategory ?? "stock") === category);
  },

  async listAllMaterials() {
    const { data, error } = await createCloudflareClient().from("inventory_materials").select("*").order("material_name");
    if (error) throw error;
    return (data ?? []).map(material);
  },

  /**
   * Malzeme oluÅŸturur. 'equipment' kategorisi seÃ§ildiÄŸinde kalem stok hareketine
   * girmez, yalnÄ±z zimmet akÄ±ÅŸÄ±nda kullanÄ±lÄ±r. AÅŸama 5 RPC'si yoksa eski
   * create_inventory_material Ã§aÄŸrÄ±sÄ±na dÃ¼ÅŸÃ¼lÃ¼r (kategori 'stock' kalÄ±r).
   */
  async createMaterial(
    input: Omit<Material, "id" | "createdAt" | "updatedAt">,
    options: { category?: MaterialCategory; vehicleId?: string | null } = {},
  ) {
    const unit = dbUnits[input.unit];
    if (!unit) throw new Error("Production ÅŸemasÄ± yalnÄ±z Adet, Metre ve Kg birimlerini destekliyor.");
    const cloudflare = createCloudflareClient();
    const category = options.category ?? input.materialCategory ?? "stock";
    const { data, error } = await cloudflare.rpc("create_inventory_item", {
      p_material_name: input.materialName,
      p_material_code: input.materialCode || null,
      p_unit: unit,
      p_initial_quantity: input.stockQuantity,
      p_notes: input.notes,
      p_material_category: category,
      p_vehicle_id: options.vehicleId ?? null,
    });
    if (!error) return material(data);
    if (!isMissingSchemaError(error)) throw error;
    if (category === "equipment" || options.vehicleId) {
      throw new Error("Ekipman kalemleri iÃ§in AÅŸama 5 migration'Ä± uygulanmalÄ±dÄ±r.");
    }
    const fallback = await cloudflare.rpc("create_inventory_material", {
      p_material_name: input.materialName,
      p_material_code: input.materialCode || null,
      p_unit: unit,
      p_initial_quantity: input.stockQuantity,
      p_notes: input.notes,
    });
    if (fallback.error) throw fallback.error;
    return material(fallback.data);
  },

  async updateMaterial(id: string, input: Partial<Material>) {
    const payload: Record<string, unknown> = {};
    if (input.materialCode !== undefined) payload.material_code = input.materialCode || null;
    if (input.materialName !== undefined) payload.material_name = input.materialName;
    if (input.unit !== undefined) { if (!dbUnits[input.unit]) throw new Error("GeÃ§ersiz stok birimi."); payload.unit = dbUnits[input.unit]; }
    if (input.notes !== undefined) payload.notes = input.notes;
    const { data, error } = await createCloudflareClient().from("inventory_materials").update(payload).eq("id", id).select().single();
    if (error) throw error;
    return material(data);
  },

  async listStockMovements(materialId?: string) {
    const s = createCloudflareClient();
    let query = s.from("inventory_movements").select("*").order("created_at", { ascending: false });
    if (materialId) query = query.eq("material_id", materialId);
    const { data, error } = await query;
    if (error) throw error;
    return (data ?? []).map(movement);
  },

  async recordStockMovement(params: { materialId: string; type: StockMovementType; quantity: number; description: string | null; userId: string }) {
    if (params.type === "adjustment") {
      const { error } = await createCloudflareClient().rpc("record_inventory_adjustment", { p_material_id: params.materialId, p_new_quantity: params.quantity, p_description: params.description });
      if (error) throw error;
      const rows = await inventoryService.listStockMovements(params.materialId);
      const found = rows[0];
      if (!found) throw new Error("Stok dÃ¼zeltildi ancak hareket kaydÄ± okunamadÄ±.");
      return found;
    }
    const movementType: "in" | "out" = params.type === "out" ? "out" : "in";
    const description = (params.description ?? "").trim();
    // Ã‡Ä±kÄ±ÅŸta kullanÄ±m yeri zorunludur; veritabanÄ± kÄ±sÄ±tÄ± da aynÄ± kuralÄ± uygular.
    if (movementType === "out" && description.length < 2) {
      throw new Error("Stok Ã§Ä±kÄ±ÅŸÄ± iÃ§in kullanÄ±m yeri / aÃ§Ä±klama zorunludur (en az 2 karakter).");
    }
    const { error } = await createCloudflareClient().rpc("record_inventory_movement", { p_material_id: params.materialId, p_movement_type: movementType, p_quantity: params.quantity, p_usage_location: movementType === "out" ? description : null, p_description: description || null });
    if (error) throw error;
    const rows = await inventoryService.listStockMovements(params.materialId);
    const found = rows[0];
    if (!found) throw new Error("Stok hareketi kaydedildi ancak okunamadÄ±.");
    return found;
  },
};

