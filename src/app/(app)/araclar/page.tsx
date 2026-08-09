"use client";

import { useEffect, useMemo, useState } from "react";
import { Plus, Truck as TruckIcon, Search } from "lucide-react";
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
import { vehiclesService } from "@/services/vehicles.service";
import { teamsService } from "@/services/teams.service";
import { Vehicle, VEHICLE_TYPE_LABELS, Team } from "@/types/domain";
import { formatDate, daysUntil } from "@/lib/utils";

interface VehicleFormValues {
  plate: string; brand: string; model: string; year: number; vehicleType: Vehicle["vehicleType"];
  isActive: boolean; assignedTeamId: string | null; mileage: number;
  lastMaintenanceDate: string | null; nextMaintenanceMileage: number | null;
  inspectionDate: string | null; insuranceDate: string | null; note: string | null;
}

const emptyValues: VehicleFormValues = {
  plate: "", brand: "", model: "", year: new Date().getFullYear(), vehicleType: "kamyonet",
  isActive: true, assignedTeamId: null, mileage: 0, lastMaintenanceDate: null,
  nextMaintenanceMileage: null, inspectionDate: null, insuranceDate: null, note: null,
};

function VehicleForm({ defaultValues, onSubmit, onCancel }: { defaultValues: VehicleFormValues; onSubmit: (v: VehicleFormValues) => Promise<void>; onCancel: () => void }) {
  const [teams, setTeams] = useState<Team[]>([]);
  const { register, handleSubmit, control, formState: { isSubmitting } } = useForm<VehicleFormValues>({ defaultValues });

  useEffect(() => { teamsService.list().then(setTeams); }, []);

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Plaka</Label><Input {...register("plate", { required: true })} /></div>
        <div className="space-y-1.5">
          <Label>Araç Tipi</Label>
          <Controller control={control} name="vehicleType" render={({ field }) => (
            <Select value={field.value} onValueChange={field.onChange}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent>{Object.entries(VEHICLE_TYPE_LABELS).map(([k, v]) => <SelectItem key={k} value={k}>{v}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </div>
      </div>
      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5"><Label>Marka</Label><Input {...register("brand", { required: true })} /></div>
        <div className="space-y-1.5"><Label>Model</Label><Input {...register("model", { required: true })} /></div>
        <div className="space-y-1.5"><Label>Yıl</Label><Input type="number" {...register("year", { valueAsNumber: true })} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Atanmış Ekip</Label>
          <Controller control={control} name="assignedTeamId" render={({ field }) => (
            <Select value={field.value ?? "none"} onValueChange={(v) => field.onChange(v === "none" ? null : v)}>
              <SelectTrigger><SelectValue /></SelectTrigger>
              <SelectContent><SelectItem value="none">Atanmadı</SelectItem>{teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}</SelectContent>
            </Select>
          )} />
        </div>
        <div className="space-y-1.5"><Label>Kilometre</Label><Input type="number" {...register("mileage", { valueAsNumber: true })} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Son Bakım Tarihi</Label><Input type="date" {...register("lastMaintenanceDate")} /></div>
        <div className="space-y-1.5"><Label>Sonraki Bakım KM</Label><Input type="number" {...register("nextMaintenanceMileage", { valueAsNumber: true })} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Muayene Tarihi</Label><Input type="date" {...register("inspectionDate")} /></div>
        <div className="space-y-1.5"><Label>Sigorta Tarihi</Label><Input type="date" {...register("insuranceDate")} /></div>
      </div>
      <div className="space-y-1.5"><Label>Not</Label><Textarea rows={2} {...register("note")} /></div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Kaydet"}</Button>
      </DialogFooter>
    </form>
  );
}

export default function AraclarPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Vehicle | null>(null);

  async function load() {
    setLoading(true);
    const [v, t] = await Promise.all([vehiclesService.list(), teamsService.list()]);
    setVehicles(v);
    setTeams(t);
    setLoading(false);
  }

  useEffect(() => { load(); }, []);

  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "-";

  const groups = useMemo(() => {
    const filtered = vehicles.filter((v) => !search || `${v.plate} ${v.brand} ${v.model}`.toLowerCase().includes(search.toLowerCase()));
    return {
      active: filtered.filter((v) => v.isActive),
      inspection: filtered.filter((v) => { const d = daysUntil(v.inspectionDate); return d !== null && d <= 30; }),
      inactive: filtered.filter((v) => !v.isActive),
    };
  }, [vehicles, search]);

  async function handleCreate(values: VehicleFormValues) {
    try { await vehiclesService.create(values); toast.success("Araç eklendi."); setCreateOpen(false); load(); }
    catch { toast.error("Araç eklenemedi."); }
  }
  async function handleUpdate(values: VehicleFormValues) {
    if (!selected) return;
    try { await vehiclesService.update(selected.id, values); toast.success("Araç güncellendi."); setSelected(null); load(); }
    catch { toast.error("Güncelleme başarısız."); }
  }

  function renderTable(list: Vehicle[]) {
    if (loading) return <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>;
    if (list.length === 0) return <EmptyState icon={TruckIcon} title="Araç bulunamadı" />;
    return (
      <div className="border rounded-lg overflow-hidden">
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Plaka</TableHead><TableHead>Marka / Model</TableHead><TableHead>Tip</TableHead>
              <TableHead>Ekip</TableHead><TableHead>KM</TableHead><TableHead>Muayene</TableHead><TableHead className="w-16"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((v) => {
              const inspDays = daysUntil(v.inspectionDate);
              return (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.plate}</TableCell>
                  <TableCell className="text-muted-foreground">{v.brand} {v.model} ({v.year})</TableCell>
                  <TableCell><Badge variant="outline">{VEHICLE_TYPE_LABELS[v.vehicleType]}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{teamName(v.assignedTeamId)}</TableCell>
                  <TableCell className="text-muted-foreground">{v.mileage.toLocaleString("tr-TR")} km</TableCell>
                  <TableCell>
                    {inspDays !== null && inspDays <= 30 ? (
                      <Badge variant="warning">{formatDate(v.inspectionDate)}</Badge>
                    ) : (
                      <span className="text-muted-foreground">{formatDate(v.inspectionDate)}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <PermissionGate permission="vehicles.update">
                      <Button size="sm" variant="ghost" onClick={() => setSelected(v)}>Düzenle</Button>
                    </PermissionGate>
                  </TableCell>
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
        title="Araçlar"
        description="Filo ve bakım/muayene takibi"
        actions={
          <PermissionGate permission="vehicles.create">
            <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Araç Ekle</Button>
          </PermissionGate>
        }
      />

      <div className="relative max-w-sm mb-4">
        <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input className="pl-8" placeholder="Plaka, marka veya model ara..." value={search} onChange={(e) => setSearch(e.target.value)} />
      </div>

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">Aktif ({groups.active.length})</TabsTrigger>
          <TabsTrigger value="inspection">Muayenesi Yaklaşan ({groups.inspection.length})</TabsTrigger>
          <TabsTrigger value="inactive">Pasif ({groups.inactive.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active">{renderTable(groups.active)}</TabsContent>
        <TabsContent value="inspection">{renderTable(groups.inspection)}</TabsContent>
        <TabsContent value="inactive">{renderTable(groups.inactive)}</TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Yeni Araç Ekle</DialogTitle></DialogHeader>
          <VehicleForm defaultValues={emptyValues} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>
      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Aracı Düzenle</DialogTitle></DialogHeader>
          {selected && <VehicleForm defaultValues={selected} onSubmit={handleUpdate} onCancel={() => setSelected(null)} />}
        </DialogContent>
      </Dialog>
    </div>
  );
}
