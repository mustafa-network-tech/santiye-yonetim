"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { CheckCircle2, ListChecks, Plus, Trash2, XCircle } from "lucide-react";
import { toast } from "sonner";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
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
  CABINET_STAGE_LABELS,
  CABINET_TYPES,
  CabinetStage,
  CabinetType,
  ProjectCabinet,
  requiredCabinetStages,
} from "@/types/phase4";

const NEW_CABINET_DEFAULTS = {
  cabinet_type: "T7" as CabinetType,
  cabinet_no: "1",
  sd_code: "",
  location: "",
  coordinates: "",
  notes: "",
  tracks_excavation: false,
};

function personnelLabel(person: Personnel): string {
  return `${person.firstName} ${person.lastName}`.trim();
}

export function ProjectCabinetsPanel({
  projectId,
  onChanged,
}: {
  projectId: string;
  onChanged: () => void;
}) {
  const { can } = useAuth();
  const canWrite = can("projects.update");

  const [cabinets, setCabinets] = useState<ProjectCabinet[]>([]);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [createForm, setCreateForm] = useState(NEW_CABINET_DEFAULTS);
  const [saving, setSaving] = useState(false);
  const [detailCabinetId, setDetailCabinetId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const rows = await projectsService.listCabinets(projectId);
      setCabinets(rows);
    } catch (error) {
      toast.error("Dolaplar yüklenemedi.", { description: (error as Error).message });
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

  const detailCabinet = useMemo(
    () => cabinets.find((cabinet) => cabinet.id === detailCabinetId) ?? null,
    [cabinets, detailCabinetId]
  );

  async function refresh() {
    await load();
    onChanged();
  }

  async function handleCreate() {
    if (!/^[0-9]{3}$/.test(createForm.sd_code.trim())) {
      toast.error("SD kodu üç haneli sayı olmalıdır (ör. 014).");
      return;
    }
    const cabinetNo = Number(createForm.cabinet_no);
    if (!Number.isInteger(cabinetNo) || cabinetNo <= 0) {
      toast.error("Dolap numarası pozitif tam sayı olmalıdır.");
      return;
    }
    setSaving(true);
    try {
      await projectsService.createCabinet(projectId, {
        cabinet_type: createForm.cabinet_type,
        cabinet_no: cabinetNo,
        sd_code: createForm.sd_code,
        location: createForm.location,
        coordinates: createForm.coordinates,
        notes: createForm.notes,
        tracks_excavation: createForm.tracks_excavation,
      });
      toast.success("Dolap eklendi.");
      setCreateOpen(false);
      setCreateForm(NEW_CABINET_DEFAULTS);
      await refresh();
    } catch (error) {
      toast.error("Dolap eklenemedi.", { description: (error as Error).message });
    } finally {
      setSaving(false);
    }
  }

  async function handleDelete(cabinet: ProjectCabinet) {
    try {
      await projectsService.removeCabinet(cabinet.id);
      toast.success("Dolap silindi.");
      await refresh();
    } catch (error) {
      toast.error("Dolap silinemedi.", { description: (error as Error).message });
    }
  }

  return (
    <Card>
      <CardHeader className="flex flex-row items-center justify-between space-y-0">
        <CardTitle>Dolaplar</CardTitle>
        <PermissionGate permission="projects.update">
          <Button size="sm" variant="outline" onClick={() => setCreateOpen(true)}>
            <Plus className="h-4 w-4" /> Yeni Dolap
          </Button>
        </PermissionGate>
      </CardHeader>
      <CardContent>
        {loading ? (
          <div className="space-y-2">
            {Array.from({ length: 3 }).map((_, index) => <Skeleton key={index} className="h-10" />)}
          </div>
        ) : cabinets.length === 0 ? (
          <p className="py-6 text-center text-sm text-muted-foreground">
            Bu projede henüz dolap tanımlanmadı.
          </p>
        ) : (
          <div className="overflow-auto">
            <Table>
              <TableHeader>
                <TableRow>
                  <TableHead>Dolap</TableHead>
                  <TableHead>SD</TableHead>
                  <TableHead>Mevki</TableHead>
                  <TableHead>Aşama</TableHead>
                  <TableHead>Kazı</TableHead>
                  <TableHead>Durum</TableHead>
                  <TableHead />
                </TableRow>
              </TableHeader>
              <TableBody>
                {cabinets.map((cabinet) => {
                  const required = requiredCabinetStages(cabinet.tracks_excavation);
                  const done = required.filter((stage) =>
                    cabinet.progress.some((item) => item.stage === stage)
                  ).length;
                  return (
                    <TableRow key={cabinet.id}>
                      <TableCell className="font-medium">
                        {cabinet.cabinet_type} · {cabinet.cabinet_no}
                      </TableCell>
                      <TableCell>{cabinet.sd_code}</TableCell>
                      <TableCell className="text-muted-foreground">{cabinet.location ?? "—"}</TableCell>
                      <TableCell className="text-muted-foreground">{done} / {required.length}</TableCell>
                      <TableCell className="text-muted-foreground">
                        {cabinet.tracks_excavation ? "Takipli" : "—"}
                      </TableCell>
                      <TableCell>
                        <Badge variant={cabinet.is_completed ? "success" : "secondary"}>
                          {cabinet.is_completed ? "Tamamlandı" : "Devam Ediyor"}
                        </Badge>
                      </TableCell>
                      <TableCell className="space-x-2 text-right">
                        <Button size="sm" variant="outline" onClick={() => setDetailCabinetId(cabinet.id)}>
                          <ListChecks className="h-4 w-4" /> Aşamalar
                        </Button>
                        {canWrite && (
                          <ConfirmDialog
                            trigger={
                              <Button size="sm" variant="destructive"><Trash2 className="h-4 w-4" /></Button>
                            }
                            title="Dolabı sil"
                            description={`"${cabinet.cabinet_type} · SD ${cabinet.sd_code}" dolabı ve aşama kayıtları silinecek. Onaylıyor musunuz?`}
                            onConfirm={() => handleDelete(cabinet)}
                          />
                        )}
                      </TableCell>
                    </TableRow>
                  );
                })}
              </TableBody>
            </Table>
          </div>
        )}
      </CardContent>

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Yeni Dolap</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="grid grid-cols-3 gap-3">
              <div className="space-y-1.5">
                <Label>Dolap Tipi</Label>
                <Select
                  value={createForm.cabinet_type}
                  onValueChange={(value) =>
                    setCreateForm({ ...createForm, cabinet_type: value as CabinetType })
                  }
                >
                  <SelectTrigger><SelectValue /></SelectTrigger>
                  <SelectContent>
                    {CABINET_TYPES.map((type) => (
                      <SelectItem key={type} value={type}>{type}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              </div>
              <div className="space-y-1.5">
                <Label>Dolap No</Label>
                <Input
                  type="number"
                  min={1}
                  value={createForm.cabinet_no}
                  onChange={(event) => setCreateForm({ ...createForm, cabinet_no: event.target.value })}
                />
              </div>
              <div className="space-y-1.5">
                <Label>SD Kodu</Label>
                <Input
                  maxLength={3}
                  placeholder="014"
                  value={createForm.sd_code}
                  onChange={(event) => setCreateForm({ ...createForm, sd_code: event.target.value })}
                />
              </div>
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
              Kazı süreci bu dolapta takip edilecek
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

      <Dialog open={!!detailCabinet} onOpenChange={(open) => !open && setDetailCabinetId(null)}>
        <DialogContent className="max-w-3xl">
          <DialogHeader>
            <DialogTitle>
              Dolap Aşamaları · {detailCabinet ? `${detailCabinet.cabinet_type} · SD ${detailCabinet.sd_code}` : ""}
            </DialogTitle>
          </DialogHeader>
          {detailCabinet && (
            <CabinetDetail
              cabinet={detailCabinet}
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

function CabinetDetail({
  cabinet,
  personnel,
  canWrite,
  onChanged,
}: {
  cabinet: ProjectCabinet;
  personnel: Personnel[];
  canWrite: boolean;
  onChanged: () => Promise<void>;
}) {
  const required = useMemo(
    () => requiredCabinetStages(cabinet.tracks_excavation),
    [cabinet.tracks_excavation]
  );
  const recorded = useMemo(
    () => new Map(cabinet.progress.map((item) => [item.stage, item])),
    [cabinet.progress]
  );

  const [stage, setStage] = useState<CabinetStage>(required[0] ?? "cable");
  const [leaderId, setLeaderId] = useState("none");
  const [progressDate, setProgressDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [cableInfo, setCableInfo] = useState("");
  const [energyCableInfo, setEnergyCableInfo] = useState("");
  const [transferInfo, setTransferInfo] = useState("");
  const [notes, setNotes] = useState("");
  const [busy, setBusy] = useState(false);

  const leaderName = useMemo(() => {
    const person = personnel.find((item) => item.id === leaderId);
    return person ? personnelLabel(person) : null;
  }, [personnel, leaderId]);

  async function saveProgress() {
    if (!leaderName) {
      toast.error("Aşama kaydı için ekip başı seçilmelidir.");
      return;
    }
    if (stage === "energy_cable" && !energyCableInfo.trim()) {
      toast.error("Enerji kablosu bilgisi zorunludur.");
      return;
    }
    if (stage === "transfer" && !transferInfo.trim()) {
      toast.error("Devir bilgisi zorunludur.");
      return;
    }
    setBusy(true);
    try {
      await projectsService.saveCabinetProgress({
        cabinet_id: cabinet.id,
        stage,
        cable_info: stage === "cable" ? cableInfo : null,
        energy_cable_info: stage === "energy_cable" ? energyCableInfo : null,
        transfer_info: stage === "transfer" ? transferInfo : null,
        team_leader_personnel_id: leaderId === "none" ? null : leaderId,
        team_leader_name: leaderName,
        progress_date: progressDate,
        notes,
      });
      setNotes("");
      toast.success("Aşama kaydedildi.");
      await onChanged();
    } catch (error) {
      toast.error("Aşama kaydedilemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  async function removeProgress(id: string) {
    setBusy(true);
    try {
      await projectsService.removeCabinetProgress(id);
      toast.success("Aşama kaydı silindi.");
      await onChanged();
    } catch (error) {
      toast.error("Kayıt silinemedi.", { description: (error as Error).message });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-2 gap-4 text-sm sm:grid-cols-4">
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Mevki</p>
          <p className="text-foreground font-medium break-words">{cabinet.location ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Koordinat</p>
          <p className="text-foreground font-medium break-words">{cabinet.coordinates ?? "—"}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Tamamlanma</p>
          <p className="text-foreground font-medium">{formatDate(cabinet.completed_at)}</p>
        </div>
        <div>
          <p className="text-xs text-muted-foreground mb-0.5">Notlar</p>
          <p className="text-foreground font-medium break-words">{cabinet.notes ?? "—"}</p>
        </div>
      </div>

      <div className="border rounded-md p-3">
        <p className="text-sm font-medium text-foreground mb-2">
          Aşama Sırası · Devir öncesi tüm aşamalar zorunludur
        </p>
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Aşama</TableHead>
              <TableHead>Ekip Başı</TableHead>
              <TableHead>Tarih</TableHead>
              <TableHead>Bilgi</TableHead>
              <TableHead />
            </TableRow>
          </TableHeader>
          <TableBody>
            {required.map((item) => {
              const entry = recorded.get(item);
              return (
                <TableRow key={item}>
                  <TableCell>
                    <span className="flex items-center gap-2">
                      {entry ? (
                        <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                      ) : (
                        <XCircle className="h-4 w-4 text-muted-foreground/40 shrink-0" />
                      )}
                      <span className={entry ? "text-foreground" : "text-muted-foreground"}>
                        {CABINET_STAGE_LABELS[item]}
                      </span>
                    </span>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{entry?.team_leader_name ?? "—"}</TableCell>
                  <TableCell className="text-muted-foreground">
                    {entry ? formatDate(entry.progress_date) : "—"}
                  </TableCell>
                  <TableCell className="text-muted-foreground break-words">
                    {entry?.transfer_info ?? entry?.energy_cable_info ?? entry?.cable_info ?? "—"}
                  </TableCell>
                  <TableCell className="text-right">
                    {canWrite && entry && (
                      <ConfirmDialog
                        trigger={
                          <Button size="sm" variant="destructive"><Trash2 className="h-4 w-4" /></Button>
                        }
                        title="Aşama kaydını sil"
                        description={`"${CABINET_STAGE_LABELS[item]}" aşama kaydı silinecek. Onaylıyor musunuz?`}
                        onConfirm={() => removeProgress(entry.id)}
                      />
                    )}
                  </TableCell>
                </TableRow>
              );
            })}
          </TableBody>
        </Table>
      </div>

      {canWrite && (
        <div className="border rounded-md p-3 space-y-3">
          <p className="text-sm font-medium text-foreground">Aşama Kaydet</p>
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
            <div className="space-y-1.5">
              <Label>Aşama</Label>
              <Select value={stage} onValueChange={(value) => setStage(value as CabinetStage)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {required.map((item) => (
                    <SelectItem key={item} value={item}>{CABINET_STAGE_LABELS[item]}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
            <div className="space-y-1.5">
              <Label>Ekip Başı</Label>
              <Select value={leaderId} onValueChange={setLeaderId}>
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
          </div>
          {stage === "cable" && (
            <div className="space-y-1.5">
              <Label>Kablo Bilgisi</Label>
              <Input value={cableInfo} onChange={(event) => setCableInfo(event.target.value)} />
            </div>
          )}
          {stage === "energy_cable" && (
            <div className="space-y-1.5">
              <Label>Enerji Kablosu Bilgisi</Label>
              <Input value={energyCableInfo} onChange={(event) => setEnergyCableInfo(event.target.value)} />
            </div>
          )}
          {stage === "transfer" && (
            <div className="space-y-1.5">
              <Label>Devir Bilgisi</Label>
              <Input value={transferInfo} onChange={(event) => setTransferInfo(event.target.value)} />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Not</Label>
            <Textarea rows={2} value={notes} onChange={(event) => setNotes(event.target.value)} />
          </div>
          <Button variant="outline" onClick={saveProgress} disabled={busy}>
            <Plus className="h-4 w-4" /> Aşamayı Kaydet
          </Button>
        </div>
      )}
    </div>
  );
}
