"use client";

import { useEffect, useMemo, useState } from "react";
import { Download, Plus, Settings2, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { downloadProductionWord } from "@/lib/production-word";
import { productionsService } from "@/services/productions.service";
import { projectsService } from "@/services/projects.service";
import { workPlansService } from "@/services/workplans.service";
import type { DailyWorkPlan, Project } from "@/types/domain";
import type { ProductionDefinition, ProductionEntry } from "@/types/phase3";

type Leader = { id: string; name: string; projectName: string; projectCode: string };
type FormItem = { definitionId: string; quantity: string };

const today = () => new Intl.DateTimeFormat("en-CA", { timeZone: "Europe/Istanbul" }).format(new Date());

export default function ImalatlarPage() {
  const { can } = useAuth();
  const current = today();
  const [date, setDate] = useState(current);
  const [from, setFrom] = useState(`${current.slice(0, 7)}-01`);
  const [to, setTo] = useState(current);
  const [plan, setPlan] = useState<DailyWorkPlan | null>(null);
  const [entries, setEntries] = useState<ProductionEntry[]>([]);
  const [report, setReport] = useState<ProductionEntry[]>([]);
  const [definitions, setDefinitions] = useState<ProductionDefinition[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);
  const [editor, setEditor] = useState<{ leader: Leader; entry: ProductionEntry | null } | null>(null);
  const [projectId, setProjectId] = useState("");
  const [projectName, setProjectName] = useState("");
  const [projectCode, setProjectCode] = useState("");
  const [items, setItems] = useState<FormItem[]>([]);
  const [definitionOpen, setDefinitionOpen] = useState(false);
  const [newDefinition, setNewDefinition] = useState({ name: "", unit: "ADET" });
  const [loading, setLoading] = useState(false);

  const leaders = useMemo<Leader[]>(() => {
    const map = new Map<string, Leader>();
    for (const team of plan?.entries ?? []) {
      const chief = team.memberSnapshots?.find((member) => member.isChief);
      const id = team.leaderPersonnelId || chief?.personnelId;
      if (id && !map.has(id)) {
        map.set(id, {
          id,
          name: chief?.fullName || "Ekip Başı",
          projectName: team.projectName,
          projectCode: team.projectCode,
        });
      }
    }
    return [...map.values()];
  }, [plan]);

  async function loadDay(nextDate = date) {
    setLoading(true);
    try {
      const [nextPlan, nextEntries] = await Promise.all([
        workPlansService.getByDate(nextDate),
        productionsService.listEntries(nextDate, nextDate),
      ]);
      setPlan(nextPlan);
      setEntries(nextEntries);
    } catch (error) {
      toast.error("Günlük imalat bilgileri yüklenemedi", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }

  useEffect(() => {
    Promise.all([
      productionsService.listDefinitions(),
      projectsService.list(),
      productionsService.listEntries(from, to),
    ]).then(([defs, projectRows, rows]) => {
      setDefinitions(defs);
      setProjects(projectRows.filter((project) => !project.isArchived));
      setReport(rows);
    }).catch((error) => toast.error("İmalat modülü yüklenemedi", { description: error.message }));
    void loadDay(current);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  function openEditor(leader: Leader) {
    const entry = entries.find((row) => row.team_leader_personnel_id === leader.id) ?? null;
    const job = entry?.jobs[0];
    setEditor({ leader, entry });
    setProjectId(job?.project_id ?? "");
    setProjectName(job?.project_name_snapshot ?? leader.projectName);
    setProjectCode(job?.project_code_snapshot ?? leader.projectCode);
    setItems(job?.items.map((item) => ({
      definitionId: item.production_item_definition_id ?? "",
      quantity: String(item.quantity),
    })) ?? []);
  }

  async function saveEntry() {
    if (!editor || !plan || projectName.trim().length < 2 || items.length === 0) {
      toast.error("Proje ve en az bir geçerli imalat kalemi zorunludur");
      return;
    }
    if (items.some((item) => !item.definitionId || Number(item.quantity) <= 0)) {
      toast.error("İmalat miktarlarını kontrol edin");
      return;
    }
    setLoading(true);
    try {
      await productionsService.saveEntry({
        entry_id: editor.entry?.id,
        work_date: date,
        leader_id: editor.leader.id,
        leader_name: editor.leader.name,
        work_plan_id: plan.id,
        jobs: [{
          project_id: projectId || null,
          project_name: projectName.trim(),
          project_code: projectCode.trim(),
          source: projectId ? "manual" : "work_plan",
          sort_order: 0,
          items: items.map((item, index) => ({
            definition_id: item.definitionId,
            quantity: Number(item.quantity),
            sort_order: index,
          })),
        }],
      });
      toast.success("İmalat kaydedildi");
      setEditor(null);
      await loadDay();
      setReport(await productionsService.listEntries(from, to));
    } catch (error) {
      toast.error("İmalat kaydedilemedi", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }

  async function removeEntry(entryId: string) {
    if (!window.confirm("Bu imalat kaydı silinsin mi?")) return;
    try {
      await productionsService.remove(entryId);
      toast.success("İmalat kaydı silindi");
      setEditor(null);
      await loadDay();
    } catch (error) {
      toast.error("Kayıt silinemedi", { description: (error as Error).message });
    }
  }

  async function saveDefinition() {
    if (newDefinition.name.trim().length < 2 || !newDefinition.unit.trim()) return;
    try {
      const saved = await productionsService.saveDefinition({ ...newDefinition, is_active: true });
      setDefinitions((currentRows) => [...currentRows, saved].sort((a, b) => a.name.localeCompare(b.name, "tr")));
      setNewDefinition({ name: "", unit: "ADET" });
      toast.success("İmalat tanımı eklendi");
    } catch (error) {
      toast.error("Tanım eklenemedi", { description: (error as Error).message });
    }
  }

  async function loadReport() {
    if (from > to) return toast.error("Başlangıç tarihi bitişten sonra olamaz");
    try {
      setReport(await productionsService.listEntries(from, to));
    } catch {
      toast.error("Rapor yüklenemedi");
    }
  }

  return <div>
    <PageHeader title="İmalatlar" description="Günlük ekip başı imalat girişleri ve tarih aralıklı raporlar" actions={<div className="flex gap-2">
      {can("productions.update") && <Button variant="outline" onClick={() => setDefinitionOpen(true)}><Settings2 className="h-4 w-4" /> Tanımlar</Button>}
      <Button variant="outline" onClick={() => downloadProductionWord(report, from, to)}><Download className="h-4 w-4" /> Word</Button>
    </div>} />

    <Card className="mb-6"><CardHeader><CardTitle>Günlük Giriş</CardTitle></CardHeader><CardContent className="space-y-4">
      <div className="max-w-xs"><Label>Tarih</Label><Input type="date" value={date} onChange={(event) => { setDate(event.target.value); void loadDay(event.target.value); }} /></div>
      {!plan && !loading && <p className="text-sm text-muted-foreground">Bu tarihte iş planı bulunmuyor.</p>}
      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">{leaders.map((leader) => {
        const entry = entries.find((row) => row.team_leader_personnel_id === leader.id);
        return <Button key={leader.id} variant="outline" className="h-auto justify-between p-4" onClick={() => openEditor(leader)}>
          <span className="text-left"><strong className="block">{leader.name}</strong><span className="text-xs text-muted-foreground">{leader.projectName}</span></span>
          <span className="text-xs">{entry ? "Düzenle" : "Giriş Yap"}</span>
        </Button>;
      })}</div>
    </CardContent></Card>

    <Card><CardHeader><CardTitle>İmalat Raporu</CardTitle></CardHeader><CardContent className="space-y-4">
      <div className="flex flex-wrap items-end gap-3"><div><Label>Başlangıç</Label><Input type="date" value={from} onChange={(event) => setFrom(event.target.value)} /></div><div><Label>Bitiş</Label><Input type="date" value={to} onChange={(event) => setTo(event.target.value)} /></div><Button onClick={loadReport}>Raporu Getir</Button></div>
      <div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Tarih</TableHead><TableHead>Ekip Başı</TableHead><TableHead>Proje</TableHead><TableHead>İmalat</TableHead><TableHead className="text-right">Miktar</TableHead></TableRow></TableHeader><TableBody>
        {report.flatMap((entry) => entry.jobs.flatMap((job) => job.items.map((item) => <TableRow key={item.id}><TableCell>{entry.work_date}</TableCell><TableCell>{entry.team_leader_name_snapshot}</TableCell><TableCell>{job.project_name_snapshot}</TableCell><TableCell>{item.item_name_snapshot}</TableCell><TableCell className="text-right">{Number(item.quantity).toLocaleString("tr-TR")} {item.unit_snapshot}</TableCell></TableRow>)))}
      </TableBody></Table></div>
    </CardContent></Card>

    <Dialog open={Boolean(editor)} onOpenChange={(open) => !open && setEditor(null)}><DialogContent className="max-h-[90vh] overflow-y-auto"><DialogHeader><DialogTitle>{editor?.leader.name} · {date}</DialogTitle></DialogHeader><div className="space-y-4">
      <div><Label>Proje</Label><Select value={projectId || "plan"} onValueChange={(value) => { if (value === "plan") { setProjectId(""); setProjectName(editor?.leader.projectName ?? ""); setProjectCode(editor?.leader.projectCode ?? ""); } else { const project = projects.find((row) => row.id === value); if (project) { setProjectId(project.id); setProjectName(project.projectName); setProjectCode(project.projectCode); } } }}><SelectTrigger><SelectValue /></SelectTrigger><SelectContent><SelectItem value="plan">İş planındaki proje</SelectItem>{projects.map((project) => <SelectItem key={project.id} value={project.id}>{project.projectCode} · {project.projectName}</SelectItem>)}</SelectContent></Select></div>
      <Input value={projectName} onChange={(event) => setProjectName(event.target.value)} placeholder="Proje adı" />
      {items.map((item, index) => <div key={index} className="grid grid-cols-[1fr_110px_auto] gap-2"><Select value={item.definitionId} onValueChange={(value) => setItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, definitionId: value } : row))}><SelectTrigger><SelectValue placeholder="İmalat" /></SelectTrigger><SelectContent>{definitions.filter((row) => row.is_active).map((row) => <SelectItem key={row.id} value={row.id}>{row.name} · {row.unit}</SelectItem>)}</SelectContent></Select><Input type="number" min="0.001" step="0.001" value={item.quantity} onChange={(event) => setItems((rows) => rows.map((row, rowIndex) => rowIndex === index ? { ...row, quantity: event.target.value } : row))} /><Button size="icon" variant="outline" onClick={() => setItems((rows) => rows.filter((_, rowIndex) => rowIndex !== index))}><Trash2 className="h-4 w-4" /></Button></div>)}
      <Button variant="outline" className="w-full" onClick={() => setItems((rows) => [...rows, { definitionId: definitions.find((row) => row.is_active)?.id ?? "", quantity: "" }])}><Plus className="h-4 w-4" /> İmalat Ekle</Button>
      {can("productions.update") && <Button className="w-full" disabled={loading} onClick={saveEntry}>Kaydet</Button>}
      {editor?.entry && can("productions.delete") && <Button variant="destructive" className="w-full" onClick={() => removeEntry(editor.entry!.id)}><Trash2 className="h-4 w-4" /> Tek Kaydı Sil</Button>}
    </div></DialogContent></Dialog>

    <Dialog open={definitionOpen} onOpenChange={setDefinitionOpen}><DialogContent><DialogHeader><DialogTitle>İmalat Tanımları</DialogTitle></DialogHeader><div className="space-y-3"><div className="grid grid-cols-[1fr_100px] gap-2"><Input value={newDefinition.name} onChange={(event) => setNewDefinition((value) => ({ ...value, name: event.target.value }))} placeholder="İmalat adı" /><Input value={newDefinition.unit} onChange={(event) => setNewDefinition((value) => ({ ...value, unit: event.target.value }))} placeholder="Birim" /></div><Button className="w-full" onClick={saveDefinition}><Plus className="h-4 w-4" /> Tanım Ekle</Button>{definitions.map((definition) => <Button key={definition.id} variant="outline" className="w-full justify-between" onClick={async () => { const saved = await productionsService.saveDefinition({ ...definition, is_active: !definition.is_active }); setDefinitions((rows) => rows.map((row) => row.id === saved.id ? saved : row)); }}><span>{definition.name} · {definition.unit}</span><span>{definition.is_active ? "Aktif" : "Pasif"}</span></Button>)}</div></DialogContent></Dialog>
  </div>;
}
