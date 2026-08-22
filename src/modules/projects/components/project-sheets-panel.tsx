"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Trash2, ListChecks } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Checkbox } from "@/components/ui/checkbox";
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { Textarea } from "@/components/ui/textarea";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { PermissionGate } from "@/components/shared/permission-gate";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";
import { personnelService } from "@/services/personnel.service";
import { projectsService } from "@/services/projects.service";
import type { Personnel } from "@/types/domain";
import {
  ProjectSheet,
  ProjectTypeKey,
  SHEET_MANUAL_STATUS_LABELS,
  SHEET_PROGRESS_STAGE_LABELS,
  SheetManualStatus,
  SheetProgressStage,
} from "@/types/phase4";

const NEW_SHEET_DEFAULTS = {
  sheet_no: "",
  address: "",
  location: "",
  coordinates: "",
  hp_count: "",
  notes: "",
  tracks_excavation: false,
};

const STATUS_VARIANT: Record<SheetManualStatus, "secondary" | "default" | "warning" | "success"> = {
  not_started: "secondary",
  excavation_permit_waiting: "warning",
  in_progress: "default",
  completed: "success",
};

function personnelLabel(person: Personnel): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

export function ProjectSheetsPanel({
  projectId,
  projectTypeKey,
  onChanged,
}: {
  projectId: string;
  projectTypeKey: ProjectTypeKey;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const canWrite = can("projects.update");
  const isHpFocused = projectTypeKey === "HP_ODAKLI";

  const [sheets, setSheets] = useState<ProjectSheet[]>([]);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(NEW_SHEET_DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [detailSheetId, setDetailSheetId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await projectsService.listSheets(projectId);
      setSheets(rows);
    } catch (error) {
      toast.error("Paftalar yüklenemedi.", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }, [projectId]);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    personnelService
      .list()
      .then((rows) => setPersonnel(rows.filter((person) => person.isActive)))
      .catch(() => setPersonnel([]));
  }, []);

  const detailSheet = useMemo(
    () => sheets.find((sheet) => sheet.id === detailSheetId) ?? null,
    [sheets, detailSheetId]
  );

  async function refresh() {
    await load();
    onChanged();
  }

  async function handleCreate() {
    if (!createForm.sheet_no.trim()) {
      toast.error("Pafta numarası zorunludur.");
      return;
    }
    setSaving(true);
    try {
      await projectsService.createSheet(projectId, {
        sheet_no: createForm.sheet_no,
        address: createForm.address,
        location: createForm.location,
        coordinates: createForm.coordinates,
        hp_count: createForm.hp_count === "" ? null : Number(createForm.hp_count),
        notes: createForm.notes,
        tracks_excavation: createForm.tracks_excavation,
      });
      toast.success("Pafta eklendi.");
      setCreateOpen(false);
      setCreateForm(NEW_SHEET_DEFAULTS);
      await refresh();
    } catch (error) {
      toast.error("Pafta eklenemedi.", { description: (error as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(sheet: ProjectSheet) {
    try {
      await projectsService.removeSheet(sheet.id);
      toast.success("Pafta silindi.");
      await refresh();
    } catch (error) {
      toast.error("Pafta silinemedi.", { description: (error as Error).message });
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>Paftalar</CardTitle>
        <PermissionGate permission="projects.update">
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Yeni Pafta
          </Button>
        </PermissionGate>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-10" />)}
          </div>
        ) : sheets.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Bu projede henüz pafta tanımlanmadı.
          </p>
        ) : (
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Pafta No</TableHead>
                  <TableHead>Adres</TableHead>
                  <TableHead>HP</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead>Ekip Başı</TableHead>
                  <TableHead>Kazı</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {sheets.map((sheet) => (
                  <TableRow key={sheet.id}>
                    <TableCell className="font-medium">{sheet.sheet_no ?? sheet.name}</TableCell>
                    <TableCell className="text-muted-foreground">{sheet.address ?? "—"}</TableCell>
                    <TableCell className="text-muted-foreground">{sheet.hp_count ?? "—"}</TableCell>
                    <TableCell>
                      {isHpFocused ? (
                        <Badge variant={STATUS_VARIANT[sheet.manual_status]}>
                          {SHEET_MANUAL_STATUS_LABELS[sheet.manual_status]}
                        </Badge>
                      ) : (
                        <Badge variant={sheet.is_completed ? "success" : "secondary"}>
                          {sheet.is_completed ? "Tamamlandı" : "Devam Ediyor"}
                        </Badge>
                      )}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {sheet.completed_by_name ?? sheet.current_team_leader_name ?? "—"}
                    </TableCell>
                    <TableCell className="text-muted-foreground">
                      {sheet.tracks_excavation ? "Takipli" : "—"}
                    </TableCell>
                    <TableCell className="space-x-2 text-right">
                      <Button size="sm" variant="outline" onClick={() => setDetailSheetId(sheet.id)}>
                        <ListChecks className="h-4 w-4" /> Detay
                      </Button>
                      {canWrite && (
                        <ConfirmDialog
                          trigger={
                            <Button size="sm" variant="destructive">
                              <Trash2 className="h-4 w-4" />
                            </Button>
                          }
                          title="Paftayı sil"
                          description={`"${sheet.sheet_no ?? sheet.name}" paftası ve bağlı ilerleme kayıtları silinecek. Onaylıyor musunuz?`}
                          onConfirm={() => handleDelete(sheet)}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Yeni Pafta</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Pafta No</Label>
                <Input
                  value={createForm.sheet_no}
                  onChange={(event) => setCreateForm({ ...createForm, sheet_no: event.target.value })}
                  placeholder="P-01"
                />
              </div>
              <div className="space-y-1.5">
                <Label>HP Adedi</Label>
                <Input
                  type="number"
                  min={0}
                  value={createForm.hp_count}
                  onChange={(event) => setCreateForm({ ...createForm, hp_count: event.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Adres</Label>
              <Input
                value={createForm.address}
                onChange={(event) => setCreateForm({ ...createForm, address: event.target.value })}
              />
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div className="space-y-1.5">
                <Label>Mevki</Label>
                <Input
                  value={createForm.location}
                  onChange={(event) => setCreateForm({ ...createForm, location: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>Koordinat / Konum</Label>
                <Input
                  value={createForm.coordinates}
                  onChange={(event) => setCreateForm({ ...createForm, coordinates: event.target.value })}
                />
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Notlar</Label>
              <Textarea
                rows={2}
                value={createForm.notes}
                onChange={(event) => setCreateForm({ ...createForm, notes: event.target.value })}
              />
            </div>
            <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
              <Checkbox
                checked={createForm.tracks_excavation}
                onCheckedChange={(checked) =>
                  setCreateForm({ ...createForm, tracks_excavation: checked === true })
                }
              />
              Kazı süreci bu paftada takip edilecek
            </label>
          </div>
          <DialogFooter>
            <Button variant="outline" onClick={() => setCreateOpen(false)}>Vazgeç</Button>
            <Button onClick={handleCreate} disabled={saving}>
              {saving ? "Kaydediliyor..." : "Kaydet"}
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={!!detailSheet} onOpenChange={(open) => !open && setDetailSheetId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Pafta Detayı · {detailSheet?.sheet_no ?? detailSheet?.name ?? ""}
            </DialogTitle>
          </DialogHeader>
          {detailSheet && (
            <SheetDetail
              sheet={detailSheet}
              isHpFocused={isHpFocused}
              personnel={personnel}
              canWrite={canWrite}
              onChanged={refresh}
            />
          )}
        </DialogContent>
      </Dialog>
    </Card>
  );
}

function SheetDetail({
  sheet,
  isHpFocused,
  personnel,
  canWrite,
  onChanged,
}: {
  sheet: ProjectSheet;
  isHpFocused: boolean;
  personnel: Personnel[];
  canWrite: boolean;
  onChanged: () => Promise<void>;
}) {
  const [manualStatus, setManualStatus] = useState<SheetManualStatus>(sheet.manual_status);
  const [leaderId, setLeaderId] = useState<string>(
    sheet.current_team_leader_personnel_id ?? sheet.completed_by_personnel_id ?? "none"
  );
  const [busy, setBusy] = useState(false);

  const [fiberCount, setFiberCount] = useState("");
  const [cableQuantity, setCableQuantity] = useState("1");

  const [stage, setStage] = useState<SheetProgressStage>("cable");
  const [progressCableId, setProgressCableId] = useState("none");
  const [progressQuantity, setProgressQuantity] = useState("1");
  const [progressLeaderId, setProgressLeaderId] = useState("none");
  const [progressDate, setProgressDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [progressNotes, setProgressNotes] = useState("");

  useEffect(() => {
    setManualStatus(sheet.manual_status);
    setLeaderId(sheet.current_team_leader_personnel_id ?? sheet.completed_by_personnel_id ?? "none");
  }, [sheet]);

  const leaderName = useMemo(() => {
    const person = personnel.find((item) => item.id === leaderId);
    return person ? personnelLabel(person) : null;
  }, [personnel, leaderId]);

  const progressLeaderName = useMemo(() => {
    const person = personnel.find((item) => item.id === progressLeaderId);
    return person ? personnelLabel(person) : null;
  }, [personnel, progressLeaderId]);

  async function saveManualStatus() {
    if (manualStatus !== "not_started" && !leaderName) {
      toast.error("Ekip başı seçilmelidir.");
      return;
    }
    const personnelId = leaderId === "none" ? null : leaderId;
    setBusy(true);
    try {
      await projectsService.updateSheet(sheet.id, {
        manual_status: manualStatus,
        completed_by_personnel_id: manualStatus === "completed" ? personnelId : null,
        completed_by_name: manualStatus === "completed" ? leaderName : null,
        current_team_leader_personnel_id:
          manualStatus === "in_progress" ? personnelId : null,
        current_team_leader_name: manualStatus === "in_progress" ? leaderName : null,
      });
      toast.success("Pafta durumu güncellendi.");
      await onChanged();
    } catch (error) {
      toast.error("Durum güncellenemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function saveTracking(field: "tracks_cable" | "tracks_joint" | "tracks_obk" | "tracks_excavation", value: boolean) {
    setBusy(true);
    try {
      await projectsService.updateSheet(sheet.id, { [field]: value });
      await onChanged();
    } catch (error) {
      toast.error("Takip alanı güncellenemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function addCable() {
    const fiber = Number(fiberCount);
    const quantity = Number(cableQuantity);
    if (!Number.isFinite(fiber) || fiber <= 0 || !Number.isFinite(quantity) || quantity <= 0) {
      toast.error("Fiber sayısı ve adet pozitif olmalıdır.");
      return;
    }
    setBusy(true);
    try {
      await projectsService.addSheetCable(sheet.id, fiber, quantity);
      setFiberCount("");
      setCableQuantity("1");
      toast.success("Kablo tanımı eklendi.");
      await onChanged();
    } catch (error) {
      toast.error("Kablo tanımı eklenemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function addProgress() {
    if (!progressLeaderName) {
      toast.error("İlerleme kaydı için ekip başı seçilmelidir.");
      return;
    }
    if (stage === "cable" && progressCableId === "none") {
      toast.error("Kablo aşaması için kablo tanımı seçilmelidir.");
      return;
    }
    setBusy(true);
    try {
      await projectsService.addSheetProgress({
        sheet_id: sheet.id,
        cable_id: stage === "cable" && progressCableId !== "none" ? progressCableId : null,
        stage,
        quantity: Math.max(1, Number(progressQuantity) || 1),
        team_leader_personnel_id: progressLeaderId === "none" ? null : progressLeaderId,
        team_leader_name: progressLeaderName,
        progress_date: progressDate,
        notes: progressNotes,
      });
      setProgressNotes("");
      setProgressQuantity("1");
      toast.success("İlerleme kaydedildi.");
      await onChanged();
    } catch (error) {
      toast.error("İlerleme kaydedilemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function removeProgress(id: string) {
    setBusy(true);
    try {
      await projectsService.removeSheetProgress(id);
      toast.success("İlerleme kaydı silindi.");
      await onChanged();
    } catch (error) {
      toast.error("Kayıt silinemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function removeCable(id: string) {
    setBusy(true);
    try {
      await projectsService.removeSheetCable(id);
      toast.success("Kablo tanımı silindi.");
      await onChanged();
    } catch (error) {
      toast.error("Kablo tanımı silinemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  const cableUsage = useMemo(() => {
    const map = new Map<string, number>();
    for (const item of sheet.progress) {
      if (item.stage !== "cable" || !item.cable_id) continue;
      map.set(item.cable_id, (map.get(item.cable_id) ?? 0) + item.quantity);
    }
    return map;
  }, [sheet.progress]);

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <InfoCell label="Mevki" value={sheet.location ?? "—"} />
        <InfoCell label="Koordinat" value={sheet.coordinates ?? "—"} />
        <InfoCell label="Tamamlanma" value={formatDate(sheet.completed_at)} />
        <InfoCell label="Notlar" value={sheet.notes ?? "—"} />
      </div>

      {isHpFocused ? (
        <div className="border rounded-md p-3 space-y-3">
          <p className="text-sm font-medium text-foreground">Manuel Durum</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Durum</Label>
              <Select
                value={manualStatus}
                onValueChange={(value) => setManualStatus(value as SheetManualStatus)}
                disabled={!canWrite}
              >
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(SHEET_MANUAL_STATUS_LABELS).map(([key, label]) => (
                    <SelectItem key={key} value={key}>{label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Ekip Başı</Label>
              <Select value={leaderId} onValueChange={setLeaderId} disabled={!canWrite}>
                <SelectTrigger><SelectValue placeholder="Seçin" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Seçilmedi</SelectItem>
                  {personnel.map((person) => (
                    <SelectItem key={person.id} value={person.id}>{personnelLabel(person)}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="flex items-end">
              {canWrite && (
                <Button onClick={saveManualStatus} disabled={busy} className="w-full">
                  Durumu Kaydet
                </Button>
              )}
            </div>
          </div>
        </div>
      ) : (
        <div className="border rounded-md p-3 space-y-2">
          <p className="text-sm font-medium text-foreground">Takip Alanları</p>
          <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
            {([
              ["tracks_cable", "Kablo"],
              ["tracks_joint", "Ek"],
              ["tracks_obk", "OBK"],
              ["tracks_excavation", "Kazı"],
            ] as const).map(([field, label]) => (
              <label key={field} className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
                <Checkbox
                  checked={sheet[field]}
                  disabled={!canWrite || busy}
                  onCheckedChange={(checked) => saveTracking(field, checked === true)}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      )}

      <div className="border rounded-md p-3 space-y-3">
        <p className="text-sm font-medium text-foreground">Kablo Tanımları</p>
        {sheet.cables.length === 0 ? (
          <p className="text-sm text-muted-foreground">Kablo tanımı yok.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Fiber</TableHead>
                <TableHead>Tanımlı Adet</TableHead>
                <TableHead>Çekilen</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {sheet.cables.map((cable) => (
                <TableRow key={cable.id}>
                  <TableCell>{cable.fiber_count} FO</TableCell>
                  <TableCell>{cable.quantity}</TableCell>
                  <TableCell>{cableUsage.get(cable.id) ?? 0}</TableCell>
                  <TableCell className="text-right">
                    {canWrite && (
                      <ConfirmDialog
                        trigger={
                          <Button size="sm" variant="destructive"><Trash2 className="h-4 w-4" /></Button>
                        }
                        title="Kablo tanımını sil"
                        description="Bu kablo tanımı ve bağlı ilerleme kayıtları silinecek. Onaylıyor musunuz?"
                        onConfirm={() => removeCable(cable.id)}
                      />
                    )}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
        {canWrite && (
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Fiber Sayısı</Label>
              <Input type="number" min={1} value={fiberCount} onChange={(event) => setFiberCount(event.target.value)} />
            </div>
            <div className="space-y-1.5">
              <Label>Adet</Label>
              <Input type="number" min={1} value={cableQuantity} onChange={(event) => setCableQuantity(event.target.value)} />
            </div>
            <div className="flex items-end">
              <Button variant="outline" onClick={addCable} disabled={busy} className="w-full">
                <Plus className="h-4 w-4" /> Kablo Ekle
              </Button>
            </div>
          </div>
        )}
      </div>

      <div className="border rounded-md p-3 space-y-3">
        <p className="text-sm font-medium text-foreground">İlerleme Kayıtları</p>
        {sheet.progress.length === 0 ? (
          <p className="text-sm text-muted-foreground">İlerleme kaydı yok.</p>
        ) : (
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Aşama</TableHead>
                <TableHead>Adet</TableHead>
                <TableHead>Ekip Başı</TableHead>
                <TableHead>Tarih</TableHead>
                <TableHead />
              </TableRow>
            </TableHeader>
            <TableBody>
              {[...sheet.progress]
                .sort((a, b) => b.progress_date.localeCompare(a.progress_date))
                .map((item) => (
                  <TableRow key={item.id}>
                    <TableCell>{SHEET_PROGRESS_STAGE_LABELS[item.stage] ?? item.stage}</TableCell>
                    <TableCell>{item.quantity}</TableCell>
                    <TableCell className="text-muted-foreground">{item.team_leader_name}</TableCell>
                    <TableCell className="text-muted-foreground">{formatDate(item.progress_date)}</TableCell>
                    <TableCell className="text-right">
                      {canWrite && (
                        <ConfirmDialog
                          trigger={
                            <Button size="sm" variant="destructive"><Trash2 className="h-4 w-4" /></Button>
                          }
                          title="İlerleme kaydını sil"
                          description="Bu tek ilerleme kaydı silinecek. Onaylıyor musunuz?"
                          onConfirm={() => removeProgress(item.id)}
                        />
                      )}
                    </TableCell>
                  </TableRow>
                ))}
            </TableBody>
          </Table>
        )}
        {canWrite && (
          <div className="space-y-3">
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Aşama</Label>
                <Select value={stage} onValueChange={(value) => setStage(value as SheetProgressStage)}>
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {Object.entries(SHEET_PROGRESS_STAGE_LABELS).map(([key, label]) => (
                      <SelectItem key={key} value={key}>{label}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Kablo</Label>
                <Select
                  value={progressCableId}
                  onValueChange={setProgressCableId}
                  disabled={stage !== "cable"}
                >
                  <SelectTrigger><SelectValue placeholder="Seçin" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Seçilmedi</SelectItem>
                    {sheet.cables.map((cable) => (
                      <SelectItem key={cable.id} value={cable.id}>
                        {cable.fiber_count} FO · {cableUsage.get(cable.id) ?? 0}/{cable.quantity}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Adet</Label>
                <Input
                  type="number"
                  min={1}
                  value={progressQuantity}
                  onChange={(event) => setProgressQuantity(event.target.value)}
                />
              </div>
            </div>
            <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
              <div className="space-y-1.5">
                <Label>Ekip Başı</Label>
                <Select value={progressLeaderId} onValueChange={setProgressLeaderId}>
                  <SelectTrigger><SelectValue placeholder="Seçin" /></SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Seçilmedi</SelectItem>
                    {personnel.map((person) => (
                      <SelectItem key={person.id} value={person.id}>{personnelLabel(person)}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Tarih</Label>
                <Input type="date" value={progressDate} onChange={(event) => setProgressDate(event.target.value)} />
              </div>
              <div className="flex items-end">
                <Button variant="outline" onClick={addProgress} disabled={busy} className="w-full">
                  <Plus className="h-4 w-4" /> İlerleme Ekle
                </Button>
              </div>
            </div>
            <div className="space-y-1.5">
              <Label>Not</Label>
              <Textarea rows={2} value={progressNotes} onChange={(event) => setProgressNotes(event.target.value)} />
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

function InfoCell({ label, value }: { label: string; value: string }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      <p className="text-foreground font-medium break-words">{value}</p>
    </div>
  );
}
