"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { ArchiveRestore } from "lucide-react";
import { toast } from "sonner";
import { PageHeader } from "@/components/shared/page-header";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table";
import { useAuth } from "@/hooks/use-auth";
import { projectsService } from "@/services/projects.service";
import type { Project } from "@/types/domain";

export default function ProjeArsiviPage() {
  const { can } = useAuth();
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    projectsService.list()
      .then((rows) => setProjects(rows.filter((project) => project.isArchived)))
      .catch(() => toast.error("Proje arşivi yüklenemedi"))
      .finally(() => setLoading(false));
  }, []);

  async function restore(project: Project) {
    if (!window.confirm(`${project.projectCode} kodlu proje yeniden aktifleştirilsin mi?`)) return;
    try {
      await projectsService.update(project.id, { isArchived: false });
      setProjects((rows) => rows.filter((row) => row.id !== project.id));
      toast.success("Proje yeniden aktifleştirildi");
    } catch (error) {
      toast.error("Proje aktifleştirilemedi", { description: (error as Error).message });
    }
  }

  return <div>
    <PageHeader title="Proje Arşivi" description="Arşivlenen projeleri görüntüleyin ve yetkiniz varsa yeniden aktifleştirin" />
    <Card><CardContent className="pt-6"><div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Proje Kodu</TableHead><TableHead>Proje Adı</TableHead><TableHead>Konum</TableHead><TableHead>Durum</TableHead><TableHead /></TableRow></TableHeader><TableBody>
      {projects.map((project) => <TableRow key={project.id}><TableCell className="font-medium">{project.projectCode}</TableCell><TableCell>{project.projectName}</TableCell><TableCell>{project.location}</TableCell><TableCell>{project.status}</TableCell><TableCell className="space-x-2 text-right"><Button asChild size="sm" variant="outline"><Link href={`/projeler/${project.id}`}>Aç</Link></Button>{can("projects.update") && <Button size="sm" onClick={() => restore(project)}><ArchiveRestore className="h-4 w-4" /> Aktifleştir</Button>}</TableCell></TableRow>)}
    </TableBody></Table></div>{!loading && projects.length === 0 && <p className="py-8 text-center text-sm text-muted-foreground">Arşivlenmiş proje bulunmuyor.</p>}</CardContent></Card>
  </div>;
}
