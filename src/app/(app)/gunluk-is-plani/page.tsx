"use client";

import { useEffect, useState } from "react";
import { Plus, Copy, MessageCircle, Save, History, CalendarDays } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { WorkPlanEntryCard } from "@/modules/workplans/components/work-plan-entry-card";
import { buildWhatsAppText } from "@/modules/workplans/utils/whatsapp";
import { workPlansService } from "@/services/workplans.service";
import { teamsService } from "@/services/teams.service";
import { personnelService } from "@/services/personnel.service";
import { vehiclesService } from "@/services/vehicles.service";
import { projectsService } from "@/services/projects.service";
import { DailyWorkPlan, DailyWorkPlanTeamEntry, Team, Personnel, Vehicle, Project } from "@/types/domain";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";

type DraftEntry = Omit<DailyWorkPlanTeamEntry, "id">;

const emptyEntry: DraftEntry = {
  teamId: "",
  vehicleId: null,
  projectId: null,
  projectFreeText: null,
  location: "",
  taskDescription: "",
  notes: null,
};

export default function GunlukIsPlaniPage() {
  const { profile } = useAuth();
  const [date, setDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [entries, setEntries] = useState<DraftEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  const [teams, setTeams] = useState<Team[]>([]);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [history, setHistory] = useState<DailyWorkPlan[]>([]);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [whatsappOpen, setWhatsappOpen] = useState(false);
  const [whatsappText, setWhatsappText] = useState("");

  useEffect(() => {
    Promise.all([teamsService.list(), personnelService.list(), vehiclesService.list(), projectsService.list()]).then(
      ([t, p, v, pr]) => {
        setTeams(t.filter((x) => x.isActive));
        setPersonnel(p);
        setVehicles(v.filter((x) => x.isActive));
        setProjects(pr.filter((x) => !x.isArchived));
      }
    );
  }, []);

  async function loadPlan(targetDate: string) {
    setLoading(true);
    const plan = await workPlansService.getByDate(targetDate);
    setEntries(plan ? plan.entries.map(({ id, ...rest }) => rest) : []);
    setLoading(false);
  }

  useEffect(() => {
    loadPlan(date);
  }, [date]);

  function addEntry() {
    setEntries((prev) => [...prev, { ...emptyEntry }]);
  }

  function updateEntry(idx: number, entry: DraftEntry) {
    setEntries((prev) => prev.map((e, i) => (i === idx ? entry : e)));
  }

  function removeEntry(idx: number) {
    setEntries((prev) => prev.filter((_, i) => i !== idx));
  }

  async function handleSave() {
    if (!profile) return;
    setSaving(true);
    try {
      await workPlansService.upsert(date, entries, profile.id);
      toast.success("Günlük iş planı kaydedildi.");
    } catch {
      toast.error("Kaydetme başarısız.");
    } finally {
      setSaving(false);
    }
  }

  async function handleCopyPreviousDay() {
    const prevDate = new Date(date);
    prevDate.setDate(prevDate.getDate() - 1);
    const prevDateStr = prevDate.toISOString().slice(0, 10);
    const prevPlan = await workPlansService.getByDate(prevDateStr);
    if (!prevPlan || prevPlan.entries.length === 0) {
      toast.error("Önceki günde plan bulunamadı.");
      return;
    }
    setEntries(prevPlan.entries.map(({ id, ...rest }) => rest));
    toast.success("Önceki günün planı kopyalandı. Kaydetmeyi unutmayın.");
  }

  async function openHistory() {
    const recent = await workPlansService.listRecent(14);
    setHistory(recent);
    setHistoryOpen(true);
  }

  function generateWhatsAppText() {
    const draftPlan: DailyWorkPlan = {
      id: "draft",
      date,
      entries: entries.map((e, i) => ({ ...e, id: `draft-${i}` })),
      createdBy: profile?.id ?? "",
      createdAt: "",
      updatedAt: "",
    };
    const text = buildWhatsAppText(draftPlan, { teams, personnel, vehicles, projects });
    setWhatsappText(text);
    setWhatsappOpen(true);
  }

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
            <Button variant="outline" onClick={handleCopyPreviousDay}><Copy className="h-4 w-4" /> Önceki Günü Kopyala</Button>
            <Button variant="outline" onClick={generateWhatsAppText}><MessageCircle className="h-4 w-4" /> WhatsApp Metni</Button>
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
              teams={teams}
              personnel={personnel}
              vehicles={vehicles}
              projects={projects}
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
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>WhatsApp Metni</DialogTitle></DialogHeader>
          <pre className="text-xs whitespace-pre-wrap bg-muted/40 border rounded-md p-3 max-h-96 overflow-y-auto font-sans">
            {whatsappText}
          </pre>
          <Button onClick={copyToClipboard}><Copy className="h-4 w-4" /> Panoya Kopyala</Button>
        </DialogContent>
      </Dialog>

      <Dialog open={historyOpen} onOpenChange={setHistoryOpen}>
        <DialogContent className="max-w-md">
          <DialogHeader><DialogTitle>Geçmiş Planlar</DialogTitle></DialogHeader>
          <div className="space-y-1 max-h-96 overflow-y-auto">
            {history.map((h) => (
              <button
                key={h.id}
                onClick={() => {
                  setDate(h.date);
                  setHistoryOpen(false);
                }}
                className="w-full text-left px-3 py-2 rounded-md hover:bg-accent text-sm flex items-center justify-between"
              >
                <span>{formatDate(h.date)}</span>
                <span className="text-xs text-muted-foreground">{h.entries.length} ekip</span>
              </button>
            ))}
            {history.length === 0 && <p className="text-sm text-muted-foreground px-3 py-2">Geçmiş plan bulunamadı.</p>}
          </div>
        </DialogContent>
      </Dialog>
    </div>
  );
}
