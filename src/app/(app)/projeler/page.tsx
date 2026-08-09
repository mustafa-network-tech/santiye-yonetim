"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, FolderKanban, Archive } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { ProjectStatusBadge, ProjectPriorityBadge } from "@/components/shared/status-badge";
import { ProjectForm } from "@/modules/projects/components/project-form";
import { emptyProjectValues } from "@/modules/projects/schemas/project.schema";
import { projectsService } from "@/services/projects.service";
import { Project, PROJECT_CATEGORY_LABELS, PROJECT_STATUS_LABELS } from "@/types/domain";
import { formatDate } from "@/lib/utils";

export default function ProjelerPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [categoryFilter, setCategoryFilter] = useState("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [showArchived, setShowArchived] = useState(false);
  const [createOpen, setCreateOpen] = useState(false);

  async function load() {
    setLoading(true);
    const data = await projectsService.list();
    setProjects(data);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const filtered = useMemo(() => {
    return projects.filter((p) => {
      if (!showArchived && p.isArchived) return false;
      if (search && !`${p.projectName} ${p.projectCode} ${p.location}`.toLowerCase().includes(search.toLowerCase()))
        return false;
      if (categoryFilter !== "all" && p.category !== categoryFilter) return false;
      if (statusFilter !== "all" && p.status !== statusFilter) return false;
      return true;
    });
  }, [projects, search, categoryFilter, statusFilter, showArchived]);

  async function handleCreate(values: any) {
    try {
      await projectsService.create(values);
      toast.success("Proje oluşturuldu.");
      setCreateOpen(false);
      load();
    } catch {
      toast.error("Proje oluşturulamadı.");
    }
  }

  return (
    <div>
      <PageHeader
        title="Projeler"
        description={`${filtered.length} proje listeleniyor`}
        actions={
          <PermissionGate permission="projects.create">
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Yeni Proje
            </Button>
          </PermissionGate>
        }
      />

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Proje adı, ID veya mevki ara..."
            value={search}
            onChange={(e) => setSearch(e.target.value)}
          />
        </div>
        <Select value={categoryFilter} onValueChange={setCategoryFilter}>
          <SelectTrigger className="w-full sm:w-40"><SelectValue placeholder="Kategori" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Kategoriler</SelectItem>
            {Object.entries(PROJECT_CATEGORY_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={setStatusFilter}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Durum" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Durumlar</SelectItem>
            {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant={showArchived ? "secondary" : "outline"}
          onClick={() => setShowArchived((s) => !s)}
          className="shrink-0"
        >
          <Archive className="h-4 w-4" /> Arşiv
        </Button>
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}
        </div>
      ) : filtered.length === 0 ? (
        <EmptyState
          icon={FolderKanban}
          title="Proje bulunamadı"
          description="Arama veya filtre kriterlerinizi değiştirin ya da yeni bir proje ekleyin."
        />
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Proje ID</TableHead>
                <TableHead>Proje Adı</TableHead>
                <TableHead>Kategori</TableHead>
                <TableHead>Mevki</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>Öncelik</TableHead>
                <TableHead>Hedef Tarih</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id} className="cursor-pointer">
                  <TableCell className="font-medium">
                    <Link href={`/projeler/${p.id}`} className="hover:underline">{p.projectCode}</Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/projeler/${p.id}`} className="hover:underline">{p.projectName}</Link>
                  </TableCell>
                  <TableCell><Badge variant="outline">{PROJECT_CATEGORY_LABELS[p.category]}</Badge></TableCell>
                  <TableCell className="text-muted-foreground">{p.location}</TableCell>
                  <TableCell><ProjectStatusBadge status={p.status} /></TableCell>
                  <TableCell><ProjectPriorityBadge priority={p.priority} /></TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(p.targetDate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Yeni Proje Ekle</DialogTitle></DialogHeader>
          <ProjectForm
            defaultValues={emptyProjectValues}
            onSubmit={handleCreate}
            onCancel={() => setCreateOpen(false)}
          />
        </DialogContent>
      </Dialog>
    </div>
  );
}
