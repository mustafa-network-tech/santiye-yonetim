"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Truck as TruckIcon, Search, Fuel, Boxes, AlertTriangle, FileDown } from "lucide-react";
import { toast } from "sonner";
import { useForm, Controller } from "react-hook-form";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { vehiclesService } from "@/services/vehicles.service";
import { teamsService } from "@/services/teams.service";
import { personnelService } from "@/services/personnel.service";
import { downloadVehicleEquipmentWord } from "@/lib/vehicle-equipment-word";
import { Vehicle, VEHICLE_TYPE_LABELS, Team, Personnel } from "@/types/domain";
import { VehicleDocumentAlert, VehicleEquipmentItem, VehicleFuelLog, VEHICLE_DOCUMENT_LABELS } from "@/types/phase5";
import { formatDate, daysUntil } from "@/lib/utils";

/** Muayene ve sigorta uyarı eşiği (gün). */
const ALERT_WINDOW_DAYS = 15;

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

interface FuelFormValues { fuelDate: string; odometerKm: number; liters: number; totalAmount: number | null; notes: string }

function FuelForm({ vehicle, onSubmit, onCancel }: { vehicle: Vehicle; onSubmit: (values: FuelFormValues) => Promise<void>; onCancel: () => void }) {
  const { register, handleSubmit, formState: { isSubmitting } } = useForm<FuelFormValues>({
    defaultValues: {
      fuelDate: new Date().toISOString().slice(0, 10),
      odometerKm: vehicle.mileage, liters: 0, totalAmount: null, notes: "",
    },
  });
  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <p className="text-sm text-muted-foreground">
        <span className="font-medium text-foreground">{vehicle.plate}</span> — Kayıtlı kilometre:{" "}
        <span className="font-medium text-foreground">{vehicle.mileage.toLocaleString("tr-TR")} km</span>
      </p>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Tarih</Label><Input type="date" {...register("fuelDate", { required: true })} /></div>
        <div className="space-y-1.5"><Label>Kilometre</Label><Input type="number" min={vehicle.mileage} {...register("odometerKm", { required: true, valueAsNumber: true })} /></div>
      </div>
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5"><Label>Litre</Label><Input type="number" step="0.01" min="0.01" {...register("liters", { required: true, valueAsNumber: true })} /></div>
        <div className="space-y-1.5"><Label>Tutar (₺)</Label><Input type="number" step="0.01" min="0" {...register("totalAmount", { setValueAs: (value) => (value === "" || value === null ? null : Number(value)) })} /></div>
      </div>
      <div className="space-y-1.5"><Label>Not</Label><Textarea rows={2} {...register("notes")} placeholder="Ör. istasyon, fiş numarası..." /></div>
      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Yakıt Kaydı Ekle"}</Button>
      </DialogFooter>
    </form>
  );
}

export default function AraclarPage() {
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [alerts, setAlerts] = useState<VehicleDocumentAlert[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Vehicle | null>(null);
  const [fuelTarget, setFuelTarget] = useState<Vehicle | null>(null);
  const [fuelLogs, setFuelLogs] = useState<VehicleFuelLog[]>([]);
  const [equipmentTarget, setEquipmentTarget] = useState<Vehicle | null>(null);
  const [equipment, setEquipment] = useState<VehicleEquipmentItem[]>([]);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [v, t, p] = await Promise.all([vehiclesService.list(), teamsService.list(), personnelService.list()]);
      setVehicles(v);
      setTeams(t);
      setPersonnel(p);
      setAlerts(await vehiclesService.listDocumentAlerts(ALERT_WINDOW_DAYS));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "-";
  const personName = (id: string | null | undefined) => {
    if (!id) return "-";
    const person = personnel.find((item) => item.id === id);
    return person ? `${person.firstName} ${person.lastName}` : "-";
  };

  const groups = useMemo(() => {
    const filtered = vehicles.filter((v) => !search || `${v.plate} ${v.brand} ${v.model}`.toLowerCase().includes(search.toLowerCase()));
    const alertVehicleIds = new Set(alerts.map((alert) => alert.vehicleId));
    return {
      active: filtered.filter((v) => v.isActive),
      alerting: filtered.filter((v) => alertVehicleIds.has(v.id)),
      inactive: filtered.filter((v) => !v.isActive),
    };
  }, [vehicles, search, alerts]);

  const visibleAlerts = useMemo(() => {
    if (!search) return alerts;
    const term = search.toLowerCase();
    return alerts.filter((alert) => alert.plate.toLowerCase().includes(term));
  }, [alerts, search]);

  async function handleCreate(values: VehicleFormValues) {
    try { await vehiclesService.create(values); toast.success("Araç eklendi."); setCreateOpen(false); load(); }
    catch { toast.error("Araç eklenemedi."); }
  }
  async function handleUpdate(values: VehicleFormValues) {
    if (!selected) return;
    try { await vehiclesService.update(selected.id, values); toast.success("Araç güncellendi."); setSelected(null); load(); }
    catch { toast.error("Güncelleme başarısız."); }
  }
  async function handleDelete() {
    if (!selected) return;
    try {
      await vehiclesService.remove(selected.id);
      toast.success("Araç silindi.");
      setSelected(null);
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Araç silinemedi.");
    }
  }
  async function handleAssignPersonnel(personnelId: string | null) {
    if (!selected) return;
    try {
      await vehiclesService.assignPersonnel(selected.id, personnelId);
      toast.success(personnelId ? "Araç personele atandı." : "Personel ataması kaldırıldı.");
      setSelected({ ...selected, assignedPersonnelId: personnelId });
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Atama başarısız.");
    }
  }

  async function openFuel(vehicle: Vehicle) {
    setFuelTarget(vehicle);
    setFuelLogs(await vehiclesService.listFuelLogs(vehicle.id));
  }
  async function handleFuel(values: FuelFormValues) {
    if (!fuelTarget) return;
    try {
      await vehiclesService.recordFuelPurchase({
        vehicleId: fuelTarget.id,
        fuelDate: values.fuelDate,
        odometerKm: Number(values.odometerKm),
        liters: Number(values.liters),
        totalAmount: values.totalAmount === null ? null : Number(values.totalAmount),
        notes: values.notes || null,
      });
      toast.success("Yakıt kaydı eklendi; aracın kilometresi güncellendi.");
      setFuelLogs(await vehiclesService.listFuelLogs(fuelTarget.id));
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Yakıt kaydı eklenemedi.");
    }
  }

  async function openEquipment(vehicle: Vehicle) {
    setEquipmentTarget(vehicle);
    setEquipment(await vehiclesService.listEquipment(vehicle.id));
  }
  async function handleEquipmentExport() {
    if (!equipmentTarget) return;
    try {
      await downloadVehicleEquipmentWord(equipmentTarget, equipment);
      toast.success("Ekipman listesi indirildi.");
    } catch {
      toast.error("Ekipman listesi oluşturulamadı.");
    }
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
              <TableHead>Sorumlu Personel</TableHead><TableHead>KM</TableHead><TableHead>Muayene</TableHead>
              <TableHead>Sigorta</TableHead><TableHead className="w-52"></TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {list.map((v) => {
              const inspDays = daysUntil(v.inspectionDate);
              const insDays = daysUntil(v.insuranceDate);
              return (
                <TableRow key={v.id}>
                  <TableCell className="font-medium">{v.plate}</TableCell>
                  <TableCell className="text-muted-foreground">{v.brand} {v.model}</TableCell>
                  <TableCell><Badge variant="outline">{VEHICLE_TYPE_LABELS[v.vehicleType]}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{personName(v.assignedPersonnelId) !== "-" ? personName(v.assignedPersonnelId) : teamName(v.assignedTeamId)}</TableCell>
                  <TableCell className="text-muted-foreground">{v.mileage.toLocaleString("tr-TR")} km</TableCell>
                  <TableCell>
                    {inspDays !== null && inspDays <= ALERT_WINDOW_DAYS ? (
                      <Badge variant="warning">{formatDate(v.inspectionDate)}</Badge>
                    ) : (
                      <span className="text-muted-foreground">{formatDate(v.inspectionDate)}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    {insDays !== null && insDays <= ALERT_WINDOW_DAYS ? (
                      <Badge variant="warning">{formatDate(v.insuranceDate)}</Badge>
                    ) : (
                      <span className="text-muted-foreground">{formatDate(v.insuranceDate)}</span>
                    )}
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1 flex-wrap">
                      <PermissionGate permission="vehicles.update">
                        <Button size="sm" variant="ghost" onClick={() => openFuel(v)}><Fuel className="h-3.5 w-3.5" /> Yakıt</Button>
                      </PermissionGate>
                      <Button size="sm" variant="ghost" onClick={() => openEquipment(v)}><Boxes className="h-3.5 w-3.5" /> Ekipman</Button>
                      <PermissionGate permission="vehicles.update">
                        <Button size="sm" variant="ghost" onClick={() => setSelected(v)}>Düzenle</Button>
                      </PermissionGate>
                    </div>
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
        description="Filo, yakıt, muayene ve sigorta takibi"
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

      {!loading && visibleAlerts.length > 0 && (
        <Card className="mb-4">
          <CardContent className="pt-6">
            <h2 className="font-semibold mb-3 flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-warning" /> Muayene / Sigorta Uyarıları ({ALERT_WINDOW_DAYS} gün ve altı)
            </h2>
            <div className="space-y-2">
              {visibleAlerts.map((alert) => (
                <div key={`${alert.vehicleId}-${alert.documentType}`} className="flex items-center justify-between text-sm border-b pb-2 last:border-0 last:pb-0">
                  <span className="text-foreground">{alert.plate} · {VEHICLE_DOCUMENT_LABELS[alert.documentType]}</span>
                  <div className="flex items-center gap-2">
                    <span className="text-xs text-muted-foreground">{formatDate(alert.dueDate)}</span>
                    <Badge variant={alert.daysLeft < 0 ? "destructive" : "warning"} className="shrink-0">
                      {alert.daysLeft < 0 ? `${Math.abs(alert.daysLeft)} gün geçti` : `${alert.daysLeft} gün kaldı`}
                    </Badge>
                  </div>
                </div>
              ))}
            </div>
          </CardContent>
        </Card>
      )}

      <Tabs defaultValue="active">
        <TabsList>
          <TabsTrigger value="active">Aktif ({groups.active.length})</TabsTrigger>
          <TabsTrigger value="alerting">Muayene / Sigorta Yaklaşan ({groups.alerting.length})</TabsTrigger>
          <TabsTrigger value="inactive">Pasif ({groups.inactive.length})</TabsTrigger>
        </TabsList>
        <TabsContent value="active">{renderTable(groups.active)}</TabsContent>
        <TabsContent value="alerting">{renderTable(groups.alerting)}</TabsContent>
        <TabsContent value="inactive">{renderTable(groups.inactive)}</TabsContent>
      </Tabs>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Yeni Araç Ekle</DialogTitle></DialogHeader>
          <VehicleForm defaultValues={emptyValues} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-xl max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Aracı Düzenle</DialogTitle></DialogHeader>
          {selected && <VehicleForm defaultValues={selected} onSubmit={handleUpdate} onCancel={() => setSelected(null)} />}
          {selected && (
            <PermissionGate permission="vehicles.update">
              <div className="space-y-1.5 border-t pt-4">
                <Label>Sorumlu Personel</Label>
                <Select
                  value={selected.assignedPersonnelId ?? "none"}
                  onValueChange={(value) => handleAssignPersonnel(value === "none" ? null : value)}
                >
                  <SelectTrigger><SelectValue placeholder="Personel seçin" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Atanmadı</SelectItem>
                    {personnel.filter((person) => person.isActive).map((person) => (
                      <SelectItem key={person.id} value={person.id}>{person.firstName} {person.lastName}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                <p className="text-xs text-muted-foreground">Bir personelin üzerinde aynı anda yalnız bir araç bulunabilir.</p>
              </div>
            </PermissionGate>
          )}
          {selected && (
            <PermissionGate permission="vehicles.delete">
              <ConfirmDialog
                title="Aracı sil"
                description={`${selected.plate} plakalı aracı kalıcı olarak silmek istediğinize emin misiniz?`}
                confirmLabel="Aracı Sil"
                onConfirm={handleDelete}
                trigger={<Button type="button" variant="destructive" className="w-full">Aracı Sil</Button>}
              />
            </PermissionGate>
          )}
        </DialogContent>
      </Dialog>

      <Dialog open={!!fuelTarget} onOpenChange={(o) => !o && setFuelTarget(null)}>
        <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>{fuelTarget?.plate} — Yakıt Kayıtları</DialogTitle></DialogHeader>
          {fuelTarget && <FuelForm vehicle={fuelTarget} onSubmit={handleFuel} onCancel={() => setFuelTarget(null)} />}
          <div className="space-y-2 max-h-72 overflow-y-auto border-t pt-4">
            {fuelLogs.length === 0 && <p className="text-sm text-muted-foreground">Bu araç için yakıt kaydı yok.</p>}
            {fuelLogs.map((log) => (
              <div key={log.id} className="flex items-center justify-between border-b pb-2 text-sm last:border-0">
                <div>
                  <p className="text-foreground font-medium">{formatDate(log.fuelDate)} · {log.liters.toLocaleString("tr-TR")} L</p>
                  {log.notes && <p className="text-xs text-muted-foreground mt-0.5">{log.notes}</p>}
                </div>
                <div className="text-right">
                  <p className="text-foreground">{log.odometerKm.toLocaleString("tr-TR")} km</p>
                  <p className="text-xs text-muted-foreground">{log.totalAmount === null ? "-" : `₺${log.totalAmount.toLocaleString("tr-TR")}`}</p>
                </div>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={!!equipmentTarget} onOpenChange={(o) => !o && setEquipmentTarget(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>{equipmentTarget?.plate} — Zimmetli Ekipman</DialogTitle></DialogHeader>
          <div className="space-y-2 max-h-80 overflow-y-auto">
            {equipment.length === 0 && <p className="text-sm text-muted-foreground">Bu araca zimmetli ekipman bulunmuyor.</p>}
            {equipment.map((item) => (
              <div key={item.balanceId} className="flex items-center justify-between border-b pb-2 text-sm last:border-0">
                <div>
                  <p className="text-foreground">{item.materialName}</p>
                  {item.materialCode && <p className="text-xs text-muted-foreground">{item.materialCode}</p>}
                </div>
                <Badge variant="secondary">{item.quantity.toLocaleString("tr-TR")}</Badge>
              </div>
            ))}
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={handleEquipmentExport} disabled={equipment.length === 0}>
              <FileDown className="h-4 w-4" /> Word Listesi İndir
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </div>
  );
}
