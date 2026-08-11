"use client";

import { useEffect, useState } from "react";
import { Plus, Copy, MessageCircle, Save, History, CalendarDays, UserMinus, X, Download, Share2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Label } from "@/components/ui/label";
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from "@/components/ui/select";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { WorkPlanEntryCard } from "@/modules/workplans/components/work-plan-entry-card";
import { buildWhatsAppText } from "@/modules/workplans/utils/whatsapp";
import { createWorkPlanImage } from "@/modules/workplans/utils/work-plan-image";
import { workPlansService } from "@/services/workplans.service";
import { personnelService } from "@/services/personnel.service";
import { vehiclesService } from "@/services/vehicles.service";
import { DailyWorkPlan, DailyWorkPlanTeamEntry, Personnel, Vehicle, WorkPlanAbsence } from "@/types/domain";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";

type DraftEntry = Omit<DailyWorkPlanTeamEntry, "id">;

const emptyEntry: DraftEntry = {
  teamId: "",
  leaderPersonnelId: null,
  memberPersonnelIds: [],
  teamType: "",
  vehicleId: null,
  projectName: "",
  projectCode: "",
};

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
  const [history, setHistory] = useState<DailyWorkPlan[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [whatsappText, setWhatsappText] = useState("");
  const [workPlanImage, setWorkPlanImage] = useState("");
  const [workPlanBlob, setWorkPlanBlob] = useState<Blob | null>(null);
  const [generatingImage,setGeneratingImage]=useState(false);

  useEffect(() => {
    personnelService.list().then(setPersonnel);
  }, []);

  async function loadPlan(targetDate: string) {
    setLoading(true);
    const [plan, vehicleList] = await Promise.all([workPlansService.getByDate(targetDate), vehiclesService.list()]);
    const activeVehicles = vehicleList.filter((vehicle) => vehicle.isActive);
    setVehicles(activeVehicles);
    setEntries(plan ? plan.entries.map(({ id, ...rest }) => ({
      ...rest,
      vehicleId: rest.vehicleId || activeVehicles.find((vehicle) => vehicle.plate === rest.vehiclePlateSnapshot)?.id || null,
    })) : []);
    setAbsences(plan?.absences ?? []);
    setLoading(false);
  }

  useEffect(() => {
    loadPlan(date);
  }, [date]);

  function addEntry() {
    setEntries((prev) => [...prev, { ...emptyEntry }]);
  }

  function updateEntry(idx: number, entry: DraftEntry) {
    setEntries((prev) => prev.map((e, i) => (i === idx ? { ...entry, memberSnapshots: undefined, vehiclePlateSnapshot: undefined } : e)));
  }

  function removeEntry(idx: number) {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  }

  const assignedPersonnelIds=new Set(entries.flatMap(entry=>[...(entry.leaderPersonnelId?[entry.leaderPersonnelId]:[]),...entry.memberPersonnelIds]));

  async function handleSave() {
    if (!profile) return;
    const assignedPersonnel = entries.flatMap((entry) => [
      ...(entry.leaderPersonnelId ? [entry.leaderPersonnelId] : []),
      ...entry.memberPersonnelIds,
    ]);
    if (new Set(assignedPersonnel).size !== assignedPersonnel.length) {
      toast.error("Aynı personel bir iş planında iki ekibe atanamaz.");
      return;
    }
    const assignedVehicles = entries.flatMap((entry) => entry.vehicleId ? [entry.vehicleId] : []);
    if (new Set(assignedVehicles).size !== assignedVehicles.length) {
      toast.error("Aynı araç bir iş planında iki ekibe atanamaz.");
      return;
    }
    setSaving(true);
    try {
      const teamPeople=new Set(assignedPersonnel);if(absences.some(a=>teamPeople.has(a.personnelId))){toast.error("Personel aynı planda hem ekipte hem izinli/raporlu olamaz.");setSaving(false);return;}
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
    setEntries(prevPlan.entries.map(({ id, memberSnapshots, vehiclePlateSnapshot, ...rest }) => rest));
    toast.success("Son liste şablon olarak getirildi. Kaydettiğinizde seçili tarih için ayrı plan oluşur.");
  }

  async function openHistory() {
    const recent = await workPlansService.listRecent(14);
    setHistory(recent);
    setHistoryOpen(true);
  }

  async function generateWhatsAppText() {
    const draftPlan: DailyWorkPlan = {
      id: "draft",
      date,
      entries: entries.map((e, i) => ({ ...e, id: `draft-${i}` })),
      absences,
      createdBy: profile?.id ?? "",
      createdAt: "",
      updatedAt: "",
    };
    const text = buildWhatsAppText(draftPlan, { personnel, vehicles });
    setWhatsappText(text);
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
            <Button variant="outline" onClick={handleCopyPreviousDay}><Copy className="h-4 w-4" /> Son Listeyi Getir</Button>
            <Button variant="outline" onClick={generateWhatsAppText} disabled={generatingImage||entries.length===0}><MessageCircle className="h-4 w-4" /> {generatingImage?"Görsel Hazırlanıyor...":"WhatsApp Görseli"}</Button>
            <PermissionGate permission="work_plans.create">
              <Button onClick={handleSave} disabled={saving}>
                <Save className="h-4 w-4" /> {saving ? "Kaydediliyor..." : "Kaydet"}
              </Button>
            </PermissionGate>
          </>
        }
      />

      <div className="flex items-center gap-2 mb-6">
        <CalendarDays className="h-4 w-4 text-muted-foreground" />
        <Input type="date" value={date} onChange={(e) => setDate(e.target.value)} className="w-44" />
      </div>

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
              personnel={personnel}
              vehicles={vehicles}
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

      <Dialog open={whatsappOpen} onOpenChange={setWhatsappOpen}>
        <DialogContent className="max-w-4xl max-h-[92vh] overflow-y-auto">
          <DialogHeader><DialogTitle>Günlük İş Planı Görseli</DialogTitle></DialogHeader>
          {workPlanImage&&<img src={workPlanImage} alt="Günlük iş planı paylaşım görseli" className="w-full rounded-lg border"/>}
          <div className="flex flex-wrap gap-2"><Button onClick={shareOnWhatsApp}><Share2 className="h-4 w-4"/> WhatsApp ile Paylaş</Button><Button variant="outline" onClick={downloadImage}><Download className="h-4 w-4"/> PNG İndir</Button><Button variant="outline" onClick={copyToClipboard}><Copy className="h-4 w-4" /> Metni Kopyala</Button></div>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Geçmiş Planlar</DialogTitle></DialogHeader>
          <div className="space-y-1 max-h-96 overflow-y-auto">
            {history.map((h) => (
              <div
                key={h.id}
                className="w-full text-left px-3 py-2 rounded-md hover:bg-accent text-sm flex items-center justify-between"
              >
                <button className="flex-1 text-left" onClick={() => { setDate(h.date); setHistoryOpen(false); }}><span>{formatDate(h.date)}</span><span className="ml-2 text-xs text-muted-foreground">{h.entries.length} ekip</span></button>
                <PermissionGate permission="work_plans.delete"><Button variant="ghost" size="sm" className="text-destructive" onClick={async()=>{if(!window.confirm("Bu iş planını silmek istediğinize emin misiniz?"))return;try{await workPlansService.remove(h.id);setHistory(v=>v.filter(p=>p.id!==h.id));if(h.date===date)await loadPlan(date);toast.success("İş planı silindi.");}catch{toast.error("İş planı silinemedi.");}}}>Sil</Button></PermissionGate>
              </div>
            ))}
            {history.length === 0 && <p className="text-sm text-muted-foreground px-3 py-2">Geçmiş plan bulunamadı.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
