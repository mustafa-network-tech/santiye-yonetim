"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { RotateCcw } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { projectsService } from "@/services/projects.service";
import type { Project } from "@/types/domain";

export default function IptalProjelerPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  async function load() {
    try { setProjects(await projectsService.listCancelled()); }
    catch (error) { toast.error("İptal edilen projeler yüklenemedi", { description: (error as Error).message }); }
    finally { setLoading(false); }
  }
  useEffect(() => { void load(); }, []);
  async function reactivate(project: Project) {
    if (!window.confirm(`${project.projectName} yeniden aktif edilsin mi?`)) return;
    try { await projectsService.reactivate(project.id); toast.success("Proje yeniden aktif edildi"); await load(); }
    catch (error) { toast.error("Proje aktifleştirilemedi", { description: (error as Error).message }); }
  }
  return <div><PageHeader title="İptal Edilen Projeler" description="İptal gerekçeleri korunur; uygun projeler yeniden aktif edilebilir." />
    <Card><CardContent className="pt-6">{loading ? <p className="py-8 text-center text-muted-foreground">Yükleniyor...</p> : projects.length === 0 ? <p className="py-8 text-center text-muted-foreground">İptal edilmiş proje yok.</p> : <Table><TableHeader><TableRow><TableHead>Proje</TableHead><TableHead>Konum</TableHead><TableHead>İptal Tarihi</TableHead><TableHead>Gerekçe</TableHead><TableHead /></TableRow></TableHeader><TableBody>{projects.map((project) => <TableRow key={project.id}><TableCell><Link className="font-medium hover:underline" href={`/projeler/${project.id}`}>{project.projectCode} · {project.projectName}</Link></TableCell><TableCell>{project.location}</TableCell><TableCell>{project.cancelledAt ? new Date(project.cancelledAt).toLocaleString("tr-TR") : "—"}</TableCell><TableCell className="max-w-sm whitespace-normal">{project.cancellationReason}</TableCell><TableCell><Button size="sm" variant="outline" onClick={() => void reactivate(project)}><RotateCcw className="h-4 w-4" />Aktifleştir</Button></TableCell></TableRow>)}</TableBody></Table>}</CardContent></Card>
  </div>;
}
