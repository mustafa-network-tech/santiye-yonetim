"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { Plus, Search, FolderKanban, Archive, ChevronLeft, ChevronRight } from "lucide-react";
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
import { Project, PROJECT_STATUS_LABELS } from "@/types/domain";
import {
  CABLE_FILTER_LABELS,
  DEFAULT_PROJECT_PAGE_SIZE,
  EXCAVATION_FILTER_LABELS,
  JOINT_FILTER_LABELS,
  OBK_FILTER_LABELS,
  PROJECT_ANALYSIS_STAGE_LABELS,
  PROJECT_ARCHIVE_SCOPE_LABELS,
  PROJECT_PAGE_SIZE_OPTIONS,
  PROJECT_TYPE_KEYS,
  PROJECT_TYPE_LABELS,
  ProjectAnalysisStage,
  ProjectArchiveScope,
  ProjectTypeKey,
  TrackingFilter,
} from "@/types/phase4";
import { formatDate } from "@/lib/utils";

const ARCHIVE_SCOPE_CYCLE: ProjectArchiveScope[] = ["active", "archived", "all"];

/** Domain durum anahtarını veritabanı enum değerine çevirir. */
function toDbStatus(value: string): string {
  return value === "excavation_permit_pending" ? "excavation_permit_waiting" : value;
}

export default function ProjelerPage() {
  const [projects, setProjects] = useState<Project[]>([]);
  const [total, setTotal] = useState(0);
  const [totalPages, setTotalPages] = useState(1);
  const [loading, setLoading] = useState(true);
  const [locations, setLocations] = useState<string[]>([]);
  const [createOpen, setCreateOpen] = useState(false);

  const [searchInput, setSearchInput] = useState("");
  const [search, setSearch] = useState("");
  const [typeFilter, setTypeFilter] = useState<ProjectTypeKey | "all">("all");
  const [statusFilter, setStatusFilter] = useState("all");
  const [archiveScope, setArchiveScope] = useState<ProjectArchiveScope>("active");
  const [locationFilter, setLocationFilter] = useState("all");
  const [obkFilter, setObkFilter] = useState<TrackingFilter>("all");
  const [jointFilter, setJointFilter] = useState<TrackingFilter>("all");
  const [cableFilter, setCableFilter] = useState<TrackingFilter>("all");
  const [excavationFilter, setExcavationFilter] = useState<TrackingFilter>("all");
  const [analysisStage, setAnalysisStage] = useState<ProjectAnalysisStage | "all">("all");
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState<number>(DEFAULT_PROJECT_PAGE_SIZE);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const result = await projectsService.listPaged({
        search,
        status: statusFilter === "all" ? "all" : toDbStatus(statusFilter),
        projectTypeKey: typeFilter,
        location: locationFilter,
        obkStatus: obkFilter,
        jointStatus: jointFilter,
        cableStatus: cableFilter,
        excavationStatus: excavationFilter,
        analysisStage,
        archiveScope,
        page,
        pageSize,
      });
      setProjects(result.data);
      setTotal(result.total);
      setTotalPages(result.totalPages);
    } catch (error) {
      toast.error("Projeler yüklenemedi.", { description: (error as Error).message });
    } finally {
      setLoading(false);
    }
  }, [
    search, statusFilter, typeFilter, locationFilter, obkFilter, jointFilter,
    cableFilter, excavationFilter, analysisStage, archiveScope, page, pageSize,
  ]);

  useEffect(() => {
    load();
  }, [load]);

  // Sunucu tarafı arama yazarken her tuşta sorgu atmasın.
  useEffect(() => {
    const timer = setTimeout(() => {
      setSearch(searchInput);
      setPage(1);
    }, 350);
    return () => clearTimeout(timer);
  }, [searchInput]);

  useEffect(() => {
    projectsService
      .locationSuggestions("", 50)
      .then(setLocations)
      .catch(() => setLocations([]));
  }, []);

  // Filtre değişiminde ilk sayfaya dön.
  function onFilterChange<T>(setter: (value: T) => void) {
    return (value: T) => {
      setter(value);
      setPage(1);
    };
  }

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
        description={`${total} projeden ${projects.length} tanesi listeleniyor`}
        actions={
          <PermissionGate permission="projects.create">
            <Button onClick={() => setCreateOpen(true)}>
              <Plus className="h-4 w-4" /> Yeni Proje
            </Button>
          </PermissionGate>
        }
      />

      <div className="flex flex-col sm:flex-row gap-2 mb-2">
        <div className="relative flex-1">
          <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
          <Input
            className="pl-8"
            placeholder="Proje adı, ID veya mevki ara..."
            value={searchInput}
            onChange={(e) => setSearchInput(e.target.value)}
          />
        </div>
        <Select value={typeFilter} onValueChange={onFilterChange((v: string) => setTypeFilter(v as ProjectTypeKey | "all"))}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Proje Türü" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Türler</SelectItem>
            {PROJECT_TYPE_KEYS.map((key) => (
              <SelectItem key={key} value={key}>{PROJECT_TYPE_LABELS[key]}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={statusFilter} onValueChange={onFilterChange(setStatusFilter)}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Durum" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Durumlar</SelectItem>
            {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Button
          variant={archiveScope === "active" ? "outline" : "secondary"}
          onClick={() => {
            const next = ARCHIVE_SCOPE_CYCLE[(ARCHIVE_SCOPE_CYCLE.indexOf(archiveScope) + 1) % ARCHIVE_SCOPE_CYCLE.length];
            setArchiveScope(next);
            setPage(1);
          }}
          className="shrink-0"
        >
          <Archive className="h-4 w-4" /> {PROJECT_ARCHIVE_SCOPE_LABELS[archiveScope]}
        </Button>
      </div>

      <div className="flex flex-col sm:flex-row gap-2 mb-4">
        <Select value={locationFilter} onValueChange={onFilterChange(setLocationFilter)}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Mevki" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Mevkiler</SelectItem>
            {locations.map((location) => (
              <SelectItem key={location} value={location}>{location}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <Select value={analysisStage} onValueChange={onFilterChange((v: string) => setAnalysisStage(v as ProjectAnalysisStage | "all"))}>
          <SelectTrigger className="w-full sm:w-44"><SelectValue placeholder="Analiz Aşaması" /></SelectTrigger>
          <SelectContent>
            <SelectItem value="all">Tüm Aşamalar</SelectItem>
            {Object.entries(PROJECT_ANALYSIS_STAGE_LABELS).map(([k, v]) => (
              <SelectItem key={k} value={k}>{v}</SelectItem>
            ))}
          </SelectContent>
        </Select>
        <TrackingSelect value={obkFilter} labels={OBK_FILTER_LABELS} onChange={onFilterChange(setObkFilter)} />
        <TrackingSelect value={jointFilter} labels={JOINT_FILTER_LABELS} onChange={onFilterChange(setJointFilter)} />
        <TrackingSelect value={cableFilter} labels={CABLE_FILTER_LABELS} onChange={onFilterChange(setCableFilter)} />
        <TrackingSelect value={excavationFilter} labels={EXCAVATION_FILTER_LABELS} onChange={onFilterChange(setExcavationFilter)} />
      </div>

      {loading ? (
        <div className="space-y-2">
          {Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}
        </div>
      ) : projects.length === 0 ? (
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
                <TableHead>Tür</TableHead>
                <TableHead>Mevki</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead>İlerleme</TableHead>
                <TableHead>Öncelik</TableHead>
                <TableHead>Hedef Tarih</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {projects.map((p) => (
                <TableRow key={p.id} className="cursor-pointer">
                  <TableCell className="font-medium">
                    <Link href={`/projeler/${p.id}`} className="hover:underline">{p.projectCode}</Link>
                  </TableCell>
                  <TableCell>
                    <Link href={`/projeler/${p.id}`} className="hover:underline">{p.projectName}</Link>
                  </TableCell>
                  <TableCell>
                    <Badge variant="outline">
                      {PROJECT_TYPE_LABELS[p.projectTypeKey ?? "DIGER"]}
                    </Badge>
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.location}</TableCell>
                  <TableCell><ProjectStatusBadge status={p.status} /></TableCell>
                  <TableCell className="text-muted-foreground">{p.progressPercent ?? 0}%</TableCell>
                  <TableCell><ProjectPriorityBadge priority={p.priority} /></TableCell>
                  <TableCell className="text-muted-foreground">{formatDate(p.targetDate)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <div className="flex flex-col sm:flex-row items-center justify-between gap-2 mt-4">
        <p className="text-sm text-muted-foreground">
          Sayfa {page} / {totalPages} · toplam {total} kayıt
        </p>
        <div className="flex items-center gap-2">
          <Select
            value={String(pageSize)}
            onValueChange={(value) => {
              setPageSize(Number(value));
              setPage(1);
            }}
          >
            <SelectTrigger className="w-28"><SelectValue /></SelectTrigger>
            <SelectContent>
              {PROJECT_PAGE_SIZE_OPTIONS.map((option) => (
                <SelectItem key={option} value={String(option)}>{option} / sayfa</SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button
            variant="outline"
            size="sm"
            disabled={page <= 1 || loading}
            onClick={() => setPage((current) => Math.max(1, current - 1))}
          >
            <ChevronLeft className="h-4 w-4" /> Önceki
          </Button>
          <Button
            variant="outline"
            size="sm"
            disabled={page >= totalPages || loading}
            onClick={() => setPage((current) => Math.min(totalPages, current + 1))}
          >
            Sonraki <ChevronRight className="h-4 w-4" />
          </Button>
        </div>
      </div>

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

function TrackingSelect({
  value,
  labels,
  onChange,
}: {
  value: TrackingFilter;
  labels: Record<TrackingFilter, string>;
  onChange: (value: TrackingFilter) => void;
}) {
  return (
    <Select value={value} onValueChange={(next) => onChange(next as TrackingFilter)}>
      <SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger>
      <SelectContent>
        {(Object.entries(labels) as Array<[TrackingFilter, string]>).map(([key, label]) => (
          <SelectItem key={key} value={key}>{label}</SelectItem>
        ))}
      </SelectContent>
    </Select>
  );
}
