"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Wrench, Search } from "lucide-react";
import { toast } from "sonner";
import { useForm, Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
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
import { Assignment, Material, Personnel, Team } from "@/types/domain";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";

interface AssignFormValues {
  materialId: string; targetType: "personnel" | "team"; personnelId: string | null; teamId: string | null;
  quantity: number; assignedDate: string; conditionOnAssignment: string; note: string;
}

function AssignForm({ materials, personnel, teams, onSubmit, onCancel }: {
  materials: Material[]; personnel: Personnel[]; teams: Team[];
  onSubmit: (v: AssignFormValues) => Promise<void>; onCancel: () => void;
}) {
  const { register, handleSubmit, control, watch, formState: { isSubmitting } } = useForm<AssignFormValues>({
    defaultValues: {
      materialId: materials[0]?.id ?? "", targetType: "personnel", personnelId: null, teamId: null,
      quantity: 1, assignedDate: new Date().toISOString().slice(0, 10), conditionOnAssignment: "Yeni", note: "",
    },
  });
  const targetType = watch("targetType");

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Malzeme</Label>
        <Controller control={control} name="materialId" render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>{materials.map((m) => <SelectItem key={m.id} value={m.id}>{m.materialName} (Stok: {m.stockQuantity})</SelectItem>)}</SelectContent>
          </Select>
        )} />
      </div>

      <div className="space-y-1.5">
        <Label>Zimmet Tipi</Label>
        <Controller control={control} name="targetType" render={({ field }) => (
          <Select value={field.value} onValueChange={field.onChange}>
            <SelectTrigger><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="personnel">Personel</SelectItem>
              <SelectItem value="team">Ekip</SelectItem>
            </SelectContent>
          </Select>
        )} />
      </div>

      {targetType === "personnel" ? (
        <div className="space-y-1.5">
          <Label>Personel</Label>
          <Controller control={control} name="personnelId" render={({ field }) => (
            <Select value={field.value ?? ""} onValueChange={field.onChange}>
              <SelectTrigger><SelectValue placeholder="Personel seçin" /></SelectTrigger>
              <SelectContent>{personnel.map((p) => <SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </div>
      ) : (
        <div className="space-y-1.5">
          <Label>Ekip</Label>
          <Controller control={control} name="teamId" render={({ field }) => (
            <Select value={field.value ?? ""} onValueChange={field.onChange}>
              <SelectTrigger><SelectValue placeholder="Ekip seçin" /></SelectTrigger>
              <SelectContent>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </div>
      )}

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Miktar</Label><Input type="number" {...register("quantity", { required: true, valueAsNumber: true })} /></div>
        <div className="space-y-1.5"><Label>Zimmet Tarihi</Label><Input type="date" {...register("assignedDate")} /></div>
      </div>
      <div className="space-y-1.5"><Label>Teslim Durumu</Label><Input {...register("conditionOnAssignment")} /></div>
      <div className="space-y-1.5"><Label>Not</Label><Textarea rows={2} {...register("note")} /></div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Zimmetle"}</Button>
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
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [returnTarget, setReturnTarget] = useState<Assignment | null>(null);

  async function load() {
    setLoading(true);
    const [a, m, p, t] = await Promise.all([
      assignmentsService.list(), inventoryService.listMaterials(), personnelService.list(), teamsService.list(),
    ]);
    setAssignments(a); setMaterials(m); setPersonnel(p); setTeams(t);
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const materialName = (id: string) => materials.find((m) => m.id === id)?.materialName ?? "-";
  const personName = (id: string | null) => id ? personnel.find((p) => p.id === id) : null;
  const teamName = (id: string | null) => id ? teams.find((t) => t.id === id)?.name : null;

  const filtered = useMemo(() => {
    const getMaterialName = (id: string) => materials.find((m) => m.id === id)?.materialName ?? "-";
    const getPerson = (id: string | null) => id ? personnel.find((p) => p.id === id) : null;
    const getTeamName = (id: string | null) => id ? teams.find((t) => t.id === id)?.name : null;
    return assignments.filter((a) => {
      if (!search) return true;
      const text = `${getMaterialName(a.materialId)} ${getPerson(a.personnelId)?.firstName ?? ""} ${getPerson(a.personnelId)?.lastName ?? ""} ${getTeamName(a.teamId) ?? ""}`.toLowerCase();
      return text.includes(search.toLowerCase());
    });
  }, [assignments, search, materials, personnel, teams]);

  const active = filtered.filter((a) => a.status === "assigned");
  const returned = filtered.filter((a) => a.status !== "assigned");

  async function handleCreate(v: AssignFormValues) {
    if (!profile) return;
    try {
      await assignmentsService.create({
        materialId: v.materialId,
        personnelId: v.targetType === "personnel" ? v.personnelId : null,
        teamId: v.targetType === "team" ? v.teamId : null,
        quantity: v.quantity,
        assignedDate: v.assignedDate,
        conditionOnAssignment: v.conditionOnAssignment,
        note: v.note || null,
      }, profile.id);
      toast.success("Zimmet oluşturuldu.");
      setCreateOpen(false);
      load();
    } catch (e: any) { toast.error(e.message ?? "İşlem başarısız."); }
  }

  async function handleReturn(condition: string, status: "returned" | "lost" | "damaged") {
    if (!returnTarget || !profile) return;
    try {
      await assignmentsService.markReturned(returnTarget.id, { conditionOnReturn: condition, status }, profile.id);
      toast.success("Zimmet güncellendi.");
      setReturnTarget(null);
      load();
    } catch { toast.error("İşlem başarısız."); }
  }

  function renderTable(list: Assignment[], showReturnAction: boolean) {
    if (loading) return <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>;
    if (list.length === 0) return <EmptyState icon={Wrench} title="Zimmet bulunamadı" />;
    return (
      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Malzeme</TableHead><TableHead>Kime</TableHead><TableHead>Miktar</TableHead>
              <TableHead>Tarih</TableHead><TableHead>Durum</TableHead>{showReturnAction && <TableHead className="w-28"></TableHead>}
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((a) => {
              const person = personName(a.personnelId);
              const team = teamName(a.teamId);
              return (
                <TableRow key={a.id}>
                  <TableCell className="font-medium">{materialName(a.materialId)}</TableCell>
                  <TableCell className="text-muted-foreground">{person ? `${person.firstName} ${person.lastName}` : team ?? "-"}</TableCell>
                  <TableCell className="text-muted-foreground">{a.quantity}</TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(a.assignedDate)}</TableCell>
                  <TableCell><AssignmentStatusBadge status={a.status} /></TableCell>
                  {showReturnAction && (
                    <TableCell>
                      <PermissionGate permission="assignments.return">
                        <Button size="sm" variant="ghost" onClick={() => setReturnTarget(a)}>İade Al</Button>
                      </PermissionGate>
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
        description="Malzeme / el aleti zimmet takibi"
        actions={
          <PermissionGate permission="assignments.create">
            <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Yeni Zimmet</Button>
          </PermissionGate>
        }
      />

      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Malzeme, personel veya ekip ara..." value={search} onChange={(e) => setSearch(e.target.value)} />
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
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Yeni Zimmet Oluştur</DialogTitle></DialogHeader>
          <AssignForm materials={materials} personnel={personnel} teams={teams} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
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
