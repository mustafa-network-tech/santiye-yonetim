"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Wrench, Search, ArrowLeftRight } from "lucide-react";
import { toast } from "sonner";
import { useForm, Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { AssignmentStatusBadge } from "@/components/shared/status-badge";
import { assignmentsService } from "@/services/assignments.service";
import { inventoryService } from "@/services/inventory.service";
import { personnelService } from "@/services/personnel.service";
import { teamsService } from "@/services/teams.service";
import { vehiclesService } from "@/services/vehicles.service";
import { Assignment, Material, Personnel, Team, Vehicle } from "@/types/domain";
import { CustodyHolderType, CUSTODY_HOLDER_LABELS } from "@/types/phase5";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";

/** Zimmet hedefi olabilecek taraflar (depo hariç). */
const HOLDER_TYPES: Exclude<CustodyHolderType, "warehouse">[] = ["personnel", "team", "vehicle"];

interface AssignFormValues {
  materialId: string; targetType: Exclude<CustodyHolderType, "warehouse">;
  personnelId: string | null; teamId: string | null; vehicleId: string | null;
  quantity: number; assignedDate: string; conditionOnAssignment: string; note: string;
}

interface TransferFormValues {
  targetType: Exclude<CustodyHolderType, "warehouse">;
  targetId: string; quantity: number; note: string;
}

function HolderSelect({
  type, personnel, teams, vehicles, value, onChange, placeholder,
}: {
  type: Exclude<CustodyHolderType, "warehouse">;
  personnel: Personnel[]; teams: Team[]; vehicles: Vehicle[];
  value: string; onChange: (value: string) => void; placeholder?: string;
}) {
  const options = type === "personnel"
    ? personnel.filter((p) => p.isActive).map((p) => ({ id: p.id, label: `${p.firstName} ${p.lastName}` }))
    : type === "team"
      ? teams.map((t) => ({ id: t.id, label: t.name }))
      : vehicles.map((v) => ({ id: v.id, label: v.plate }));
  return (
    <Select value={value} onValueChange={onChange}>
      <SelectTrigger><SelectValue placeholder={placeholder ?? `${CUSTODY_HOLDER_LABELS[type]} seçin`} /></SelectTrigger>
      <SelectContent>{options.map((option) => <SelectItem key={option.id} value={option.id}>{option.label}</SelectItem>)}</SelectContent>
    </Select>
  );
}

function AssignForm({ materials, personnel, teams, vehicles, onSubmit, onCancel }: {
  materials: Material[]; personnel: Personnel[]; teams: Team[]; vehicles: Vehicle[];
  onSubmit: (v: AssignFormValues) => Promise<void>; onCancel: () => void;
}) {
  const { register, handleSubmit, control, watch, formState: { isSubmitting } } = useForm<AssignFormValues>({
    defaultValues: {
      materialId: materials[0]?.id ?? "", targetType: "personnel",
      personnelId: null, teamId: null, vehicleId: null,
      quantity: 1, assignedDate: new Date().toISOString().slice(0, 10), conditionOnAssignment: "Yeni", note: "",
    },
  });
  const targetType = watch("targetType");
  const fieldName = targetType === "personnel" ? "personnelId" : targetType === "team" ? "teamId" : "vehicleId";

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Ekipman</Label>
        <Controller control={control} name="materialId" render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger><SelectValue placeholder="Ekipman seçin" /></SelectTrigger>
            <SelectContent>{materials.map((m) => <SelectItem key={m.id} value={m.id}>{m.materialName} (Depo: {m.stockQuantity})</SelectItem>)}</SelectContent>
          </Select>
        )} />
        {materials.length === 0 && (
          <p className="text-xs text-muted-foreground">Zimmetlenebilir ekipman yok. Malzeme / Stok sayfasından &quot;Ekipman&quot; türünde kalem ekleyin.</p>
        )}
      </div>

      <div className="space-y-1.5">
        <Label>Zimmet Tipi</Label>
        <Controller control={control} name="targetType" render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{HOLDER_TYPES.map((type) => <SelectItem key={type} value={type}>{CUSTODY_HOLDER_LABELS[type]}</SelectItem>)}</SelectContent>
          </Select>
        )} />
      </div>

      <div className="space-y-1.5">
        <Label>{CUSTODY_HOLDER_LABELS[targetType]}</Label>
        <Controller control={control} name={fieldName} render={({ field }) => (
          <HolderSelect type={targetType} personnel={personnel} teams={teams} vehicles={vehicles} value={field.value ?? ""} onChange={field.onChange} />
        )} />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Miktar</Label><Input type="number" step="any" min="0.001" {...register("quantity", { required: true, valueAsNumber: true })} /></div>
        <div className="space-y-1.5"><Label>Zimmet Tarihi</Label><Input type="date" {...register("assignedDate")} /></div>
      </div>
      <div className="space-y-1.5"><Label>Teslim Durumu</Label><Input {...register("conditionOnAssignment")} /></div>
      <div className="space-y-1.5"><Label>Not</Label><Textarea rows={2} {...register("note")} /></div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting || materials.length === 0}>{isSubmitting ? "Kaydediliyor..." : "Zimmetle"}</Button>
      </DialogFooter>
    </form>
  );
}

function TransferForm({ assignment, holderLabel, personnel, teams, vehicles, onSubmit, onCancel }: {
  assignment: Assignment; holderLabel: string;
  personnel: Personnel[]; teams: Team[]; vehicles: Vehicle[];
  onSubmit: (v: TransferFormValues) => Promise<void>; onCancel: () => void;
}) {
  const { register, handleSubmit, control, watch, formState: { isSubmitting } } = useForm<TransferFormValues>({
    defaultValues: { targetType: "personnel", targetId: "", quantity: assignment.quantity, note: "" },
  });
  const targetType = watch("targetType");
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        Mevcut zimmet sahibi: <span className="font-medium text-foreground">{holderLabel}</span> · {assignment.quantity} adet
      </p>
      <div className="space-y-1.5">
        <Label>Yeni Zimmet Tipi</Label>
        <Controller control={control} name="targetType" render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{HOLDER_TYPES.map((type) => <SelectItem key={type} value={type}>{CUSTODY_HOLDER_LABELS[type]}</SelectItem>)}</SelectContent>
          </Select>
        )} />
      </div>
      <div className="space-y-1.5">
        <Label>Yeni {CUSTODY_HOLDER_LABELS[targetType]}</Label>
        <Controller control={control} name="targetId" render={({ field }) => (
          <HolderSelect type={targetType} personnel={personnel} teams={teams} vehicles={vehicles} value={field.value} onChange={field.onChange} />
        )} />
      </div>
      <div className="space-y-1.5"><Label>Miktar</Label><Input type="number" step="any" min="0.001" max={assignment.quantity} {...register("quantity", { required: true, valueAsNumber: true })} /></div>
      <div className="space-y-1.5"><Label>Not</Label><Textarea rows={2} {...register("note")} /></div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Aktarılıyor..." : "Aktar"}</Button>
      </DialogFooter>
    </form>
  );
}

function ReturnForm({ onSubmit, onCancel }: { onSubmit: (condition: string, status: "returned" | "lost" | "damaged") => Promise<void>; onCancel: () => void }) {
  const { register, handleSubmit, control, formState: { isSubmitting } } = useForm<{ condition: string; status: "returned" | "lost" | "damaged" }>({
    defaultValues: { condition: "İyi", status: "returned" },
  });
  return (
    <form onSubmit={handleSubmit((v) => onSubmit(v.condition, v.status))} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Durum</Label>
        <Controller control={control} name="status" render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="returned">İade Edildi</SelectItem>
              <SelectItem value="lost">Kayıp</SelectItem>
              <SelectItem value="damaged">Hasarlı</SelectItem>
            </SelectContent>
          </Select>
        )} />
      </div>
      <div className="space-y-1.5"><Label>Malzeme Durumu (İade)</Label><Input {...register("condition")} /></div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Kaydet"}</Button>
      </DialogFooter>
    </form>
  );
}

export default function ZimmetlerPage() {
  const { profile } = useAuth();
  const [assignments, setAssignments] = useState<Assignment[]>([]);
  const [materials, setMaterials] = useState<Material[]>([]);
  const [equipment, setEquipment] = useState<Material[]>([]);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<Assignment | null>(null);
  const [transferTarget, setTransferTarget] = useState<Assignment | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [a, m, p, t, v] = await Promise.all([
        assignmentsService.list(),
        inventoryService.listAllMaterials(),
        personnelService.list(),
        teamsService.listCustodyTargets(),
        vehiclesService.list(),
      ]);
      setAssignments(a);
      setMaterials(m);
      setEquipment(m.filter((item) => item.materialCategory === "equipment"));
      setPersonnel(p);
      setTeams(t);
      setVehicles(v);
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => { load(); }, [load]);

  const materialName = useCallback((id: string) => materials.find((m) => m.id === id)?.materialName ?? "-", [materials]);
  const holderLabel = useCallback((a: Assignment) => {
    if (a.personnelId) {
      const person = personnel.find((p) => p.id === a.personnelId);
      return person ? `${person.firstName} ${person.lastName}` : a.note ?? "-";
    }
    if (a.teamId) return teams.find((t) => t.id === a.teamId)?.name ?? a.note ?? "-";
    if (a.vehicleId) return vehicles.find((v) => v.id === a.vehicleId)?.plate ?? a.note ?? "-";
    return a.note ?? "-";
  }, [personnel, teams, vehicles]);
  const holderType = (a: Assignment): Exclude<CustodyHolderType, "warehouse"> | null =>
    a.personnelId ? "personnel" : a.teamId ? "team" : a.vehicleId ? "vehicle" : null;

  const filtered = useMemo(() => {
    if (!search) return assignments;
    const term = search.toLowerCase();
    return assignments.filter((a) => `${materialName(a.materialId)} ${holderLabel(a)}`.toLowerCase().includes(term));
  }, [assignments, search, materialName, holderLabel]);

  const active = filtered.filter((a) => a.status === "assigned");
  const returned = filtered.filter((a) => a.status !== "assigned");

  async function handleCreate(v: AssignFormValues) {
    if (!profile) return;
    try {
      await assignmentsService.create({
        materialId: v.materialId,
        personnelId: v.targetType === "personnel" ? v.personnelId : null,
        teamId: v.targetType === "team" ? v.teamId : null,
        vehicleId: v.targetType === "vehicle" ? v.vehicleId : null,
        quantity: v.quantity,
        assignedDate: v.assignedDate,
        conditionOnAssignment: v.conditionOnAssignment,
        note: v.note || null,
      }, profile.id);
      toast.success("Zimmet oluşturuldu.");
      setCreateOpen(false);
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "İşlem başarısız."); }
  }

  async function handleTransfer(v: TransferFormValues) {
    if (!transferTarget) return;
    const source = holderType(transferTarget);
    const sourceId = transferTarget.personnelId ?? transferTarget.teamId ?? transferTarget.vehicleId ?? null;
    if (!source || !sourceId) { toast.error("Kaynak zimmet çözümlenemedi."); return; }
    if (!v.targetId) { toast.error("Yeni zimmet sahibi seçin."); return; }
    try {
      await assignmentsService.transfer({
        materialId: transferTarget.materialId,
        quantity: v.quantity,
        from: { type: source, id: sourceId },
        to: { type: v.targetType, id: v.targetId },
        notes: v.note || null,
      });
      toast.success("Zimmet aktarıldı.");
      setTransferTarget(null);
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "Aktarım başarısız."); }
  }

  async function handleReturn(condition: string, status: "returned" | "lost" | "damaged") {
    if (!returnTarget || !profile) return;
    try {
      await assignmentsService.markReturned(returnTarget.id, { conditionOnReturn: condition, status }, profile.id);
      toast.success("Zimmet güncellendi.");
      setReturnTarget(null);
      load();
    } catch (error) { toast.error(error instanceof Error ? error.message : "İşlem başarısız."); }
  }

  function renderTable(list: Assignment[], showActions: boolean) {
    if (loading) return <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>;
    if (list.length === 0) return <EmptyState icon={Wrench} title="Zimmet bulunamadı" />;
    return (
      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Malzeme</TableHead><TableHead>Kime</TableHead><TableHead>Tür</TableHead><TableHead>Miktar</TableHead>
              <TableHead>Tarih</TableHead><TableHead>Durum</TableHead>{showActions && <TableHead className="w-44"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((a) => {
              const type = holderType(a);
              return (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{materialName(a.materialId)}</TableCell>
                  <TableCell className="text-muted-foreground">{holderLabel(a)}</TableCell>
                  <TableCell>{type ? <Badge variant="outline">{CUSTODY_HOLDER_LABELS[type]}</Badge> : "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{a.quantity}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(a.assignedDate)}</TableCell>
                  <TableCell><AssignmentStatusBadge status={a.status} /></TableCell>
                  {showActions && (
                    <TableCell>
                      <div className="flex gap-1 flex-wrap">
                        <PermissionGate permission="assignments.update">
                          <Button size="sm" variant="ghost" onClick={() => setTransferTarget(a)}><ArrowLeftRight className="h-3.5 w-3.5" /> Aktar</Button>
                        </PermissionGate>
                        <PermissionGate permission="assignments.return">
                          <Button size="sm" variant="ghost" onClick={() => setReturnTarget(a)}>İade Al</Button>
                        </PermissionGate>
                      </div>
                    </TableCell>
                  )}
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>
    );
  }

  return (
    <div>
      <PageHeader
        title="Zimmetler"
        description="Depo, personel, ekip ve araç arasında ekipman zimmet takibi"
        actions={
          <PermissionGate permission="assignments.create">
            <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Yeni Zimmet</Button>
          </PermissionGate>
        }
      />

      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Malzeme, personel, ekip veya araç ara..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">Aktif Zimmetler ({active.length})</TabsTrigger>
          <TabsTrigger value="history">İade Geçmişi ({returned.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active">{renderTable(active, true)}</TabsContent>
        <TabsContent value="history">{renderTable(returned, false)}</TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Yeni Zimmet Oluştur</DialogTitle></DialogHeader>
          <AssignForm materials={equipment} personnel={personnel} teams={teams} vehicles={vehicles} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!transferTarget} onOpenChange={(o) => !o && setTransferTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Zimmet Aktar</DialogTitle></DialogHeader>
          {transferTarget && (
            <TransferForm
              assignment={transferTarget}
              holderLabel={holderLabel(transferTarget)}
              personnel={personnel}
              teams={teams}
              vehicles={vehicles}
              onSubmit={handleTransfer}
              onCancel={() => setTransferTarget(null)}
            />
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!returnTarget} onOpenChange={(o) => !o && setReturnTarget(null)}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Zimmet İade / Durum Güncelle</DialogTitle></DialogHeader>
          <ReturnForm onSubmit={handleReturn} onCancel={() => setReturnTarget(null)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}
