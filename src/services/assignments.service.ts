import { createCloudflareClient } from "@/lib/cloudflare/client";
import { isMissingSchemaError } from "@/lib/cloudflare/errors";
import { Assignment } from "@/types/domain";
import { CustodyHolderType } from "@/types/phase5";

type HolderTarget = Pick<Assignment, "personnelId" | "teamId" | "vehicleId">;

function holderFields(type: string | null, id: string | null): HolderTarget {
  return {
    personnelId: type === "personnel" ? id : null,
    teamId: type === "team" ? id : null,
    vehicleId: type === "vehicle" ? id : null,
  };
}

/** Aktif zimmet bakiyesi. */
function mapBalance(row: any): Assignment { return { id: row.id, materialId: row.material_id, ...holderFields(row.holder_type, row.holder_id), quantity: Number(row.quantity), assignedDate: row.created_at.slice(0, 10), returnedDate: null, status: "assigned", conditionOnAssignment: null, conditionOnReturn: null, note: row.holder_name, createdAt: row.created_at, updatedAt: row.updated_at }; }
/** Depoya geri dÃ¶nen hareket kaydÄ± (geÃ§miÅŸ korunur). */
function mapReturn(row: any): Assignment { return { id: `return-${row.id}`, materialId: row.material_id, ...holderFields(row.from_type, row.from_id), quantity: Number(row.quantity), assignedDate: row.created_at.slice(0, 10), returnedDate: row.created_at.slice(0, 10), status: "returned", conditionOnAssignment: null, conditionOnReturn: row.notes, note: row.from_name, createdAt: row.created_at, updatedAt: row.created_at }; }
function mapIncident(row: any): Assignment { return { id: `incident-${row.id}`, materialId: row.material_id, ...holderFields(row.holder_type, row.holder_id), quantity: Number(row.quantity), assignedDate: row.created_at.slice(0, 10), returnedDate: row.created_at.slice(0, 10), status: row.status, conditionOnAssignment: null, conditionOnReturn: row.condition_note, note: row.holder_name, createdAt: row.created_at, updatedAt: row.created_at }; }

function targetOf(assignment: Pick<Assignment, "personnelId" | "teamId" | "vehicleId">): { type: CustodyHolderType; id: string } | null {
  if (assignment.personnelId) return { type: "personnel", id: assignment.personnelId };
  if (assignment.teamId) return { type: "team", id: assignment.teamId };
  if (assignment.vehicleId) return { type: "vehicle", id: assignment.vehicleId };
  return null;
}

export const assignmentsService = {
  async list() {
    const s = createCloudflareClient();
    const [balances, returns, incidents] = await Promise.all([
      s.from("inventory_custody_balances").select("*").order("updated_at", { ascending: false }),
      s.from("inventory_custody_movements").select("*").eq("to_type", "warehouse").order("created_at", { ascending: false }),
      s.from("inventory_custody_incidents").select("*").order("created_at", { ascending: false }),
    ]);
    if (balances.error) throw balances.error;
    if (returns.error) throw returns.error;
    if (incidents.error && !isMissingSchemaError(incidents.error)) throw incidents.error;
    return [...(balances.data ?? []).map(mapBalance), ...(returns.data ?? []).map(mapReturn), ...(incidents.data ?? []).map(mapIncident)];
  },

  /** Depodan personel / ekip / araÃ§ zimmetine transfer. */
  async create(input: Omit<Assignment, "id" | "createdAt" | "updatedAt" | "status" | "returnedDate" | "conditionOnReturn">, _userId: string) {
    const target = targetOf(input);
    if (!target) throw new Error("Zimmet hedefi seÃ§ilmelidir.");
    await assignmentsService.transfer({
      materialId: input.materialId,
      quantity: input.quantity,
      from: { type: "warehouse", id: null },
      to: target,
      notes: input.note ?? null,
    });
    const rows = await assignmentsService.list();
    const found = rows.find((row) => row.materialId === input.materialId && row.status === "assigned" && targetOf(row)?.id === target.id);
    if (!found) throw new Error("Zimmet kaydedildi ancak okunamadÄ±.");
    return found;
  },

  /** Depo â†” personel â†” ekip â†” araÃ§ yÃ¶nlerinin tamamÄ±nÄ± destekleyen tekil transfer. */
  async transfer(params: {
    materialId: string;
    quantity: number;
    from: { type: CustodyHolderType; id: string | null };
    to: { type: CustodyHolderType; id: string | null };
    notes: string | null;
  }) {
    if (!(params.quantity > 0)) throw new Error("Miktar sÄ±fÄ±rdan bÃ¼yÃ¼k olmalÄ±dÄ±r.");
    if (params.from.type === params.to.type && params.from.id === params.to.id) {
      throw new Error("Kaynak ve hedef aynÄ± olamaz.");
    }
    const { error } = await createCloudflareClient().rpc("transfer_inventory_custody", {
      p_material_id: params.materialId,
      p_quantity: params.quantity,
      p_from_type: params.from.type,
      p_from_id: params.from.id,
      p_to_type: params.to.type,
      p_to_id: params.to.id,
      p_notes: params.notes,
    });
    if (error) {
      if (isMissingSchemaError(error)) throw new Error("Zimmet transferi iÃ§in AÅŸama 5 migration'Ä± uygulanmalÄ±dÄ±r.");
      throw error;
    }
  },

  async markReturned(id: string, params: { conditionOnReturn: string; status: "returned" | "lost" | "damaged" }, _userId: string) {
    const current = (await assignmentsService.list()).find((a) => a.id === id && a.status === "assigned");
    if (!current) throw new Error("Aktif zimmet bulunamadÄ±.");
    if (params.status !== "returned") {
      const { error } = await createCloudflareClient().rpc("record_inventory_custody_incident", { p_request_id: crypto.randomUUID(), p_balance_id: id, p_status: params.status, p_condition_note: params.conditionOnReturn || null });
      if (error) throw error;
      return { ...current, status: params.status, returnedDate: new Date().toISOString().slice(0, 10), conditionOnReturn: params.conditionOnReturn, updatedAt: new Date().toISOString() };
    }
    const source = targetOf(current);
    if (!source) throw new Error("Zimmet sahibi Ã§Ã¶zÃ¼mlenemedi.");
    await assignmentsService.transfer({
      materialId: current.materialId,
      quantity: current.quantity,
      from: source,
      to: { type: "warehouse", id: null },
      notes: params.conditionOnReturn,
    });
    return { ...current, status: "returned" as const, returnedDate: new Date().toISOString().slice(0, 10), conditionOnReturn: params.conditionOnReturn, updatedAt: new Date().toISOString() };
  },
};
