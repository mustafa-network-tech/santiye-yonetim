"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { Plus, Copy, MessageCircle, Save, History, CalendarDays, UserMinus, X, Download, Share2, FileStack, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Label } from "@/components/ui/label";
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Textarea } from "@/components/ui/textarea";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { WorkPlanEntryCard } from "@/modules/workplans/components/work-plan-entry-card";
import { buildWhatsAppText } from "@/modules/workplans/utils/whatsapp";
import { createWorkPlanImage } from "@/modules/workplans/utils/work-plan-image";
import { workPlansService, istanbulToday } from "@/services/workplans.service";
import { personnelService } from "@/services/personnel.service";
import { vehiclesService } from "@/services/vehicles.service";
import { DailyWorkPlan, DailyWorkPlanTeamEntry, Personnel, Vehicle, WorkPlanAbsence } from "@/types/domain";
import { WorkPlanDraft, WorkPlanMonth, WorkPlanSuggestions } from "@/types/phase5";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";

type DraftEntry = Omit<DailyWorkPlanTeamEntry, "id">;

const MONTH_NAMES = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

const emptyEntry: DraftEntry = {
  teamId: "",
  leaderPersonnelId: null,
  memberPersonnelIds: [],
  teamType: "",
  vehicleId: null,
  projectName: "",
  projectCode: "",
};

function stripSnapshots(entry: DailyWorkPlanTeamEntry | DraftEntry): DraftEntry {
  const { teamId, leaderPersonnelId, memberPersonnelIds, teamType, vehicleId, projectName, projectCode } = entry;
  return { teamId, leaderPersonnelId, memberPersonnelIds, teamType, vehicleId, projectName, projectCode };
}

export default function GunlukIsPlaniPage() {
  const { profile } = useAuth();
  const [date, setDate] = useState(() => {
    const tomorrow = new Date();
    tomorrow.setDate(tomorrow.getDate() + 1);
    return `${tomorrow.getFullYear()}-${String(tomorrow.getMonth()+1).padStart(2,"0")}-${String(tomorrow.getDate()).padStart(2,"0")}`;
  });
  const [entries, setEntries] = useState<DraftEntry[]>([]);
  const [absences,setAbsences]=useState<WorkPlanAbsence[]>([]);
  const [absencePerson,setAbsencePerson]=useState("");
  const [absenceStatus,setAbsenceStatus]=useState<"leave"|"sick_report">("leave");
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [suggestions, setSuggestions] = useState<WorkPlanSuggestions>({ teamTypes: [], vehiclePlates: [] });
  const [history, setHistory] = useState<DailyWorkPlan[]>([]);
  const [months, setMonths] = useState<WorkPlanMonth[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [whatsappText, setWhatsappText] = useState("");
  const [textOnlyOpen, setTextOnlyOpen] = useState(false);
  const [workPlanImage, setWorkPlanImage] = useState("");
  const [workPlanBlob, setWorkPlanBlob] = useState<Blob | null>(null);
  const [generatingImage,setGeneratingImage]=useState(false);

  const [drafts, setDrafts] = useState<WorkPlanDraft[]>([]);
  const [draftsOpen, setDraftsOpen] = useState(false);
  const [draftTitle, setDraftTitle] = useState("");
  const [draftNotes, setDraftNotes] = useState("");
  const [draftSaving, setDraftSaving] = useState(false);
  const [activeDraftId, setActiveDraftId] = useState<string | null>(null);

  const today = istanbulToday();
  const isPastDate = date < today;

  useEffect(() => {
    personnelService.list().then(setPersonnel);
    workPlansService.suggestions().then(setSuggestions).catch(() => undefined);
  }, []);

  const loadPlan = useCallback(async (targetDate: string) => {
    setLoading(true);
    try {
      const [plan, vehicleList] = await Promise.all([workPlansService.getByDate(targetDate), vehiclesService.list()]);
      const activeVehicles = vehicleList.filter((vehicle) => vehicle.isActive);
      setVehicles(activeVehicles);
      setEntries(plan ? plan.entries.map((entry) => ({
        ...stripSnapshots(entry),
        vehicleId: entry.vehicleId || activeVehicles.find((vehicle) => vehicle.plate === entry.vehiclePlateSnapshot)?.id || null,
      })) : []);
      setAbsences(plan?.absences ?? []);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    loadPlan(date);
  }, [date, loadPlan]);

  function addEntry() {
    setEntries((prev) => [...prev, { ...emptyEntry }]);
  }

  function updateEntry(idx: number, entry: DraftEntry) {
    setEntries((prev) => prev.map((e, i) => (i === idx ? stripSnapshots(entry) : e)));
  }

  function removeEntry(idx: number) {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  }

  const assignedPersonnelIds=new Set(entries.flatMap(entry=>[...(entry.leaderPersonnelId?[entry.leaderPersonnelId]:[]),...entry.memberPersonnelIds]));

  /** Kaydetmeden önce çalışan çakışma/zorunluluk kontrolleri. */
  const validationError = useMemo(() => {
    const assignedPersonnel = entries.flatMap((entry) => [
      ...(entry.leaderPersonnelId ? [entry.leaderPersonnelId] : []),
      ...entry.memberPersonnelIds,
    ]);
    if (new Set(assignedPersonnel).size !== assignedPersonnel.length) {
      return "Aynı personel bir iş planında iki ekibe atanamaz.";
    }
    const assignedVehicles = entries.flatMap((entry) => (entry.vehicleId ? [entry.vehicleId] : []));
    if (new Set(assignedVehicles).size !== assignedVehicles.length) {
      return "Aynı araç aynı günde iki ekipte kullanılamaz.";
    }
    const assignedSet = new Set(assignedPersonnel);
    if (absences.some((absence) => assignedSet.has(absence.personnelId))) {
      return "Personel aynı planda hem ekipte hem izinli/raporlu olamaz.";
    }
    for (const [index, entry] of entries.entries()) {
      if (!entry.teamType.trim()) return `${index + 1}. ekip için ekip türü/adı zorunludur.`;
      if (!entry.leaderPersonnelId) return `${index + 1}. ekip için ekip başı seçilmelidir.`;
      const leader = personnel.find((person) => person.id === entry.leaderPersonnelId);
      if (!leader?.phone || leader.phone.trim().length < 7) {
        return `${leader ? `${leader.firstName} ${leader.lastName}` : `${index + 1}. ekip başı`} için personel kartında geçerli bir telefon numarası bulunmalıdır.`;
      }
      if (!entry.vehicleId) return `${index + 1}. ekip için araç seçilmelidir.`;
      if (entry.projectName.trim().length < 2) return `${index + 1}. ekip için proje adı en az 2 karakter olmalıdır.`;
    }
    return null;
  }, [entries, absences, personnel]);

  async function handleSave() {
    if (!profile) return;
    if (validationError) { toast.error(validationError); return; }
    setSaving(true);
    try {
      await workPlansService.upsert(date, entries, profile.id, absences);
      toast.success("Günlük iş planı kaydedildi.");
    } catch (error) {
      console.error("Günlük iş planı kaydedilemedi:", error);
      const message = error instanceof Error && error.message
        ? error.message
        : "Kaydetme başarısız. Lütfen tekrar deneyin.";
      toast.error(message);
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyPreviousDay() {
    const prevPlan = await workPlansService.getLatestBefore(date);
    if (!prevPlan || prevPlan.entries.length === 0) {
      toast.error("Daha önce kaydedilmiş bir plan bulunamadı.");
      return;
    }
    setEntries(prevPlan.entries.map(stripSnapshots));
    toast.success("Son liste şablon olarak getirildi. Kaydettiğinizde seçili tarih için ayrı plan oluşur.");
  }

  async function openHistory() {
    const [recent, monthList] = await Promise.all([workPlansService.listRecent(14), workPlansService.listMonths()]);
    setHistory(recent);
    setMonths(monthList);
    setHistoryOpen(true);
  }

  async function handleRemovePlan(plan: DailyWorkPlan) {
    try {
      await workPlansService.remove(plan.id, plan.date);
      setHistory((current) => current.filter((item) => item.id !== plan.id));
      if (plan.date === date) await loadPlan(date);
      setMonths(await workPlansService.listMonths());
      toast.success("İş planı silindi.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "İş planı silinemedi.");
    }
  }

  async function handleRemoveMonth(month: WorkPlanMonth) {
    try {
      const deleted = await workPlansService.removeMonth(month.year, month.month);
      toast.success(`${MONTH_NAMES[month.month - 1]} ${month.year} ayına ait ${deleted} plan silindi.`);
      const [recent, monthList] = await Promise.all([workPlansService.listRecent(14), workPlansService.listMonths()]);
      setHistory(recent);
      setMonths(monthList);
      await loadPlan(date);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ay bazlı silme başarısız.");
    }
  }

  async function openDrafts() {
    setDrafts(await workPlansService.listDrafts());
    setDraftsOpen(true);
  }

  async function handleSaveDraft() {
    if (entries.length === 0) { toast.error("Taslak için en az bir ekip eklemelisiniz."); return; }
    setDraftSaving(true);
    try {
      const saved = await workPlansService.saveDraft({
        id: activeDraftId,
        title: draftTitle,
        planDate: date,
        notes: draftNotes || null,
        teams: entries,
        absences,
      });
      setActiveDraftId(saved.id);
      setDraftTitle(saved.title);
      setDrafts(await workPlansService.listDrafts());
      toast.success("Taslak kaydedildi. Onaylamak için Kaydet'i kullanın.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Taslak kaydedilemedi.");
    } finally {
      setDraftSaving(false);
    }
  }

  function handleLoadDraft(draft: WorkPlanDraft) {
    setEntries((draft.teams as DraftEntry[]).map(stripSnapshots));
    setAbsences(draft.absences as WorkPlanAbsence[]);
    setDate(draft.planDate);
    setActiveDraftId(draft.id);
    setDraftTitle(draft.title);
    setDraftNotes(draft.notes ?? "");
    setDraftsOpen(false);
    toast.success("Taslak yüklendi.");
  }

  async function handleRemoveDraft(draft: WorkPlanDraft) {
    try {
      await workPlansService.removeDraft(draft.id);
      setDrafts((current) => current.filter((item) => item.id !== draft.id));
      if (activeDraftId === draft.id) setActiveDraftId(null);
      toast.success("Taslak silindi.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Taslak silinemedi.");
    }
  }

  function buildPlanText() {
    const draftPlan: DailyWorkPlan = {
      id: "draft",
      date,
      entries: entries.map((e, i) => ({ ...e, id: `draft-${i}` })),
      absences,
      createdBy: profile?.id ?? "",
      createdAt: "",
      updatedAt: "",
    };
    return buildWhatsAppText(draftPlan, { personnel, vehicles });
  }

  function showWhatsAppText() {
    setWhatsappText(buildPlanText());
    setTextOnlyOpen(true);
  }

  async function generateWhatsAppText() {
    setWhatsappText(buildPlanText());
    setGeneratingImage(true);
    try {
      const blob=await createWorkPlanImage({date,entries,absences,personnel,vehicles});
      if(workPlanImage)URL.revokeObjectURL(workPlanImage);
      setWorkPlanBlob(blob);setWorkPlanImage(URL.createObjectURL(blob));setWhatsappOpen(true);
    } catch {toast.error("İş planı görseli oluşturulamadı.");}
    finally {setGeneratingImage(false);}
  }

  async function shareOnWhatsApp(){
    if(!workPlanBlob)return;const file=new File([workPlanBlob],`gunluk-is-plani-${date}.png`,{type:"image/png"});
    try{if(navigator.share&&navigator.canShare?.({files:[file]})){await navigator.share({files:[file],title:"Günlük İş Planı",text:whatsappText});return;}downloadImage();window.open(`https://wa.me/?text=${encodeURIComponent(whatsappText)}`,"_blank","noopener,noreferrer");toast.info("Görsel indirildi; WhatsApp konuşmasına ekleyebilirsiniz.");}catch(error){if((error as Error).name!=="AbortError")toast.error("Paylaşım başlatılamadı.");}
  }
  function downloadImage(){if(!workPlanImage)return;const link=document.createElement("a");link.href=workPlanImage;link.download=`gunluk-is-plani-${date}.png`;link.click();}

  async function copyToClipboard() {
    try {
      await navigator.clipboard.writeText(whatsappText);
      toast.success("Metin panoya kopyalandı.");
    } catch {
      toast.error("Kopyalama başarısız. Metni elle seçip kopyalayabilirsiniz.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Günlük İş Planı"
        description="Her gün için ekip bazlı saha planlaması yapın"
        actions={
          <>
            <Button variant="outline" onClick={openHistory}><History className="h-4 w-4" /> Geçmiş</Button>
            <Button variant="outline" onClick={openDrafts}><FileStack className="h-4 w-4" /> Taslaklar</Button>
            <Button variant="outline" onClick={handleCopyPreviousDay}><Copy className="h-4 w-4" /> Son Listeyi Getir</Button>
            <Button variant="outline" onClick={showWhatsAppText} disabled={entries.length===0}><Copy className="h-4 w-4" /> WhatsApp Metni</Button>
            <Button variant="outline" onClick={generateWhatsAppText} disabled={generatingImage||entries.length===0}><MessageCircle className="h-4 w-4" /> {generatingImage?"Görsel Hazırlanıyor...":"WhatsApp Görseli"}</Button>
            <PermissionGate permission="work_plans.create">
              <Button variant="outline" onClick={handleSaveDraft} disabled={draftSaving||entries.length===0}>
                <FileStack className="h-4 w-4" /> {draftSaving ? "Kaydediliyor..." : "Taslak Kaydet"}
              </Button>
            </PermissionGate>
            <PermissionGate permission="work_plans.create">
              <Button onClick={handleSave} disabled={saving}>
                <Save className="h-4 w-4" /> {saving ? "Kaydediliyor..." : "Kaydet"}
              </Button>
            </PermissionGate>
          </>
        }
      />

      <div className="flex flex-wrap items-center gap-2 mb-6">
        <CalendarDays className="h-4 w-4 text-muted-foreground" />
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
        {isPastDate && <Badge variant="warning">Geçmiş tarih</Badge>}
        {activeDraftId && <Badge variant="secondary">Taslak: {draftTitle || "Adsız"}</Badge>}
      </div>

      {validationError && entries.length > 0 && (
        <div className="mb-4 rounded-md border border-destructive/40 bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {validationError}
        </div>
      )}

      <Card className="mb-6"><CardContent className="pt-6"><div className="flex items-end gap-2"><div className="flex-1 space-y-1.5"><Label>İzinli / Raporlu Personel</Label><Select value={absencePerson} onValueChange={setAbsencePerson}><SelectTrigger><SelectValue placeholder="Personel seçin"/></SelectTrigger><SelectContent>{personnel.filter(p=>p.isActive&&!assignedPersonnelIds.has(p.id)&&!absences.some(a=>a.personnelId===p.id)).map(p=><SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName}</SelectItem>)}</SelectContent></Select></div><Select value={absenceStatus} onValueChange={v=>setAbsenceStatus(v as "leave"|"sick_report")}><SelectTrigger className="w-36"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="leave">İzinli</SelectItem><SelectItem value="sick_report">Raporlu</SelectItem></SelectContent></Select><Button variant="outline" disabled={!absencePerson} onClick={()=>{const p=personnel.find(x=>x.id===absencePerson);if(p&&!assignedPersonnelIds.has(p.id)){setAbsences(v=>[...v,{personnelId:p.id,fullName:`${p.firstName} ${p.lastName}`,status:absenceStatus}]);setAbsencePerson("");}}}><UserMinus className="h-4 w-4"/> Ekle</Button></div><div className="mt-3 flex flex-wrap gap-2">{absences.map(a=><span key={a.personnelId} className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-sm">{a.fullName} · {a.status==="leave"?"İzinli":"Raporlu"}<button onClick={()=>setAbsences(v=>v.filter(x=>x.personnelId!==a.personnelId))}><X className="h-3 w-3"/></button></span>)}</div></CardContent></Card>

      {loading ? (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
          {Array.from({ length: 2 }).map((_, i) => <Skeleton key={i} className="h-80" />)}
        </div>
      ) : entries.length === 0 ? (
        <EmptyState
          icon={CalendarDays}
          title="Bu güne ait plan yok"
          description="Yeni bir ekip bloğu ekleyerek plan oluşturmaya başlayın."
          action={
            <PermissionGate permission="work_plans.create">
              <Button onClick={addEntry}><Plus className="h-4 w-4" /> Ekip Ekle</Button>
            </PermissionGate>
          }
        />
      ) : (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {entries.map((entry, idx) => (
            <WorkPlanEntryCard
              key={idx}
              entry={entry}
              index={idx}
              personnel={personnel}
              vehicles={vehicles}
              teamTypeSuggestions={suggestions.teamTypes}
              unavailablePersonnelIds={new Set([...absences.map(absence=>absence.personnelId),...entries.flatMap((other,otherIndex)=>otherIndex===idx?[]:[...(other.leaderPersonnelId?[other.leaderPersonnelId]:[]),...other.memberPersonnelIds])])}
              unavailableVehicleIds={new Set(entries.flatMap((other,otherIndex)=>otherIndex===idx||!other.vehicleId?[]:[other.vehicleId]))}
              onChange={(e) => updateEntry(idx, e)}
              onRemove={() => removeEntry(idx)}
            />
          ))}
        </div>
      )}

      {!loading && entries.length > 0 && (
        <PermissionGate permission="work_plans.create">
          <Button variant="outline" className="mt-6" onClick={addEntry}>
            <Plus className="h-4 w-4" /> Başka Ekip Ekle
          </Button>
        </PermissionGate>
      )}

      <Dialog open={textOnlyOpen} onOpenChange={setTextOnlyOpen}>
        <DialogContent className="max-w-2xl max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>WhatsApp Plan Metni</DialogTitle></DialogHeader>
          <Textarea readOnly rows={18} value={whatsappText} className="font-mono text-xs" />
          <DialogFooter>
            <Button onClick={copyToClipboard}><Copy className="h-4 w-4" /> Metni Kopyala</Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      <Dialog open={whatsappOpen} onOpenChange={setWhatsappOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Günlük İş Planı Görseli</DialogTitle></DialogHeader>
          {/* eslint-disable-next-line @next/next/no-img-element */}
          {workPlanImage&&<img src={workPlanImage} alt="Günlük iş planı paylaşım görseli" className="w-full rounded-lg border"/>}
          <div className="flex flex-wrap gap-2"><Button onClick={shareOnWhatsApp}><Share2 className="h-4 w-4"/> WhatsApp ile Paylaş</Button><Button variant="outline" onClick={downloadImage}><Download className="h-4 w-4"/> PNG İndir</Button><Button variant="outline" onClick={copyToClipboard}><Copy className="h-4 w-4" /> Metni Kopyala</Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={draftsOpen} onOpenChange={setDraftsOpen}>
        <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Plan Taslakları</DialogTitle></DialogHeader>
          <div className="space-y-3">
            <div className="space-y-1.5">
              <Label>Taslak Adı</Label>
              <Input value={draftTitle} onChange={(event) => setDraftTitle(event.target.value)} placeholder={`Taslak · ${date}`} />
            </div>
            <div className="space-y-1.5">
              <Label>Taslak Notu</Label>
              <Textarea rows={2} value={draftNotes} onChange={(event) => setDraftNotes(event.target.value)} placeholder="Bu taslakla ilgili kısa açıklama..." />
            </div>
            <PermissionGate permission="work_plans.create">
              <Button className="w-full" onClick={handleSaveDraft} disabled={draftSaving || entries.length === 0}>
                <Save className="h-4 w-4" /> {activeDraftId ? "Taslağı Güncelle" : "Yeni Taslak Kaydet"}
              </Button>
            </PermissionGate>
          </div>
          <div className="space-y-1 max-h-72 overflow-y-auto border-t pt-3">
            {drafts.length === 0 && <p className="text-sm text-muted-foreground px-3 py-2">Kayıtlı taslak bulunamadı.</p>}
            {drafts.map((draft) => (
              <div key={draft.id} className="w-full px-3 py-2 rounded-md hover:bg-accent text-sm flex items-center justify-between">
                <button className="flex-1 text-left" onClick={() => handleLoadDraft(draft)}>
                  <span className="block">{draft.title || "Adsız taslak"}</span>
                  <span className="text-xs text-muted-foreground">{formatDate(draft.planDate)} · {(draft.teams as unknown[]).length} ekip</span>
                </button>
                <PermissionGate permission="work_plans.create">
                  <ConfirmDialog
                    title="Taslağı sil"
                    description={`"${draft.title || "Adsız taslak"}" taslağı silinecek. Kaydedilmiş iş planları etkilenmez.`}
                    confirmLabel="Taslağı Sil"
                    onConfirm={() => handleRemoveDraft(draft)}
                    trigger={<Button variant="ghost" size="sm" className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
                  />
                </PermissionGate>
              </div>
            ))}
          </div>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-lg max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Geçmiş Planlar</DialogTitle></DialogHeader>
          <div className="space-y-1 max-h-72 overflow-y-auto">
            {history.map((h) => {
              const isPast = h.date < today;
              return (
                <div
                  key={h.id}
                  className="w-full text-left px-3 py-2 rounded-md hover:bg-accent text-sm flex items-center justify-between"
                >
                  <button className="flex-1 text-left" onClick={() => { setDate(h.date); setHistoryOpen(false); }}><span>{formatDate(h.date)}</span><span className="ml-2 text-xs text-muted-foreground">{h.entries.length} ekip</span></button>
                  {isPast ? (
                    <span className="text-xs text-muted-foreground">Geçmiş plan · ay bazında silinir</span>
                  ) : (
                    <PermissionGate permission="work_plans.delete">
                      <ConfirmDialog
                        title="İş planını sil"
                        description={`${formatDate(h.date)} tarihli iş planı ve tüm ekip kayıtları silinecek. Bu işlem geri alınamaz.`}
                        confirmLabel="Planı Sil"
                        onConfirm={() => handleRemovePlan(h)}
                        trigger={<Button variant="ghost" size="sm" className="text-destructive">Sil</Button>}
                      />
                    </PermissionGate>
                  )}
                </div>
              );
            })}
            {history.length === 0 && <p className="text-sm text-muted-foreground px-3 py-2">Geçmiş plan bulunamadı.</p>}
          </div>

          <div className="border-t pt-3">
            <p className="text-xs font-semibold text-muted-foreground mb-2 tracking-wide">AY BAZLI ARŞİV TEMİZLİĞİ</p>
            <p className="text-xs text-muted-foreground mb-3">
              Geçmiş tarihli planlar tek tek silinemez. Yalnızca tamamlanmış (kapanmış) aylar tek işlemde kaldırılabilir.
            </p>
            <div className="space-y-1 max-h-56 overflow-y-auto">
              {months.length === 0 && <p className="text-sm text-muted-foreground px-3 py-2">Kayıtlı ay bulunamadı.</p>}
              {months.map((month) => (
                <div key={`${month.year}-${month.month}`} className="w-full px-3 py-2 rounded-md text-sm flex items-center justify-between">
                  <div>
                    <span>{MONTH_NAMES[month.month - 1]} {month.year}</span>
                    <span className="ml-2 text-xs text-muted-foreground">{month.planCount} plan</span>
                  </div>
                  {month.isClosed ? (
                    <PermissionGate permission="work_plans.delete">
                      <ConfirmDialog
                        title={`${MONTH_NAMES[month.month - 1]} ${month.year} planlarını sil`}
                        description={`DİKKAT: Bu ayda kayıtlı ${month.planCount} günlük iş planı, tüm ekip ve izinli/raporlu kayıtlarıyla birlikte tek işlemde silinecek. Bu işlem GERİ ALINAMAZ. Devam etmeden önce veritabanı yedeği almanız önerilir.`}
                        confirmLabel={`${month.planCount} Planı Sil`}
                        onConfirm={() => handleRemoveMonth(month)}
                        trigger={<Button variant="ghost" size="sm" className="text-destructive"><Trash2 className="h-3.5 w-3.5" /> Ayı Sil</Button>}
                      />
                    </PermissionGate>
                  ) : (
                    <Badge variant="secondary">Ay kapanmadı</Badge>
                  )}
                </div>
              ))}
            </div>
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
