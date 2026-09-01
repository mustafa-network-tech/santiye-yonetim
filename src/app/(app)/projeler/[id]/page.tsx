"use client";

import { useCallback, useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Pencil, Trash2, CheckCircle2, XCircle, Ban } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionGate } from "@/components/shared/permission-gate";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ProjectStatusBadge, ProjectPriorityBadge } from "@/components/shared/status-badge";
import { ProjectForm } from "@/modules/projects/components/project-form";
import { ProjectSheetsPanel } from "@/modules/projects/components/project-sheets-panel";
import { ProjectCabinetsPanel } from "@/modules/projects/components/project-cabinets-panel";
import { projectsService } from "@/services/projects.service";
import { Project } from "@/types/domain";
import { PROJECT_TYPE_LABELS, resolveProjectTypeKey } from "@/types/phase4";
import { formatDate, formatDateTime } from "@/lib/utils";

export default function ProjeDetayPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const [project, setProject] = useState<Project | null>(null);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const data = await projectsService.getById(params.id);
      setProject(data);
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Proje yüklenemedi.");
    } finally {
      setLoading(false);
    }
  }, [params.id]);

  // Alt pafta/dolap işlemleri sonrası açık diyaloğu kapatmamak için
  // iskelet ekranını tetiklemeyen sessiz yenileme kullanılır.
  const refreshProject = useCallback(async () => {
    try {
      const data = await projectsService.getById(params.id);
      setProject(data);
    } catch {
      // Sessiz yenileme hatası kullanıcı akışını kesmez.
    }
  }, [params.id]);

  useEffect(() => {
    load();
  }, [load]);

  async function handleUpdate(values: any) {
    try {
      await projectsService.update(params.id, values);
      toast.success("Proje güncellendi.");
      setEditOpen(false);
      load();
    } catch {
      toast.error("Güncelleme başarısız.");
    }
  }

  async function handleDelete() {
    try {
      await projectsService.remove(params.id);
      toast.success("Proje silindi.");
      router.push("/projeler");
    } catch {
      toast.error("Silme işlemi başarısız.");
    }
  }

  async function handleCancel() {
    const reason = window.prompt("Projenin iptal gerekçesini yazın (en az 3 karakter):");
    if (!reason) return;
    if (reason.trim().length < 3) return toast.error("İptal gerekçesi en az 3 karakter olmalıdır.");
    try {
      await projectsService.cancel(params.id, reason);
      toast.success("Proje iptal edildi.");
      router.push("/iptal-projeler");
    } catch (error) {
      toast.error("Proje iptal edilemedi.", { description: (error as Error).message });
    }
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-64" /></div>;
  if (!project) return <p className="text-sm text-muted-foreground">Proje bulunamadı.</p>;

  const projectTypeKey = project.projectTypeKey ?? resolveProjectTypeKey(project.projectType);
  // Pafta/dolap panelleri yalnızca ilgili türlerde görünür; mevcut serbest
  // metin türlü ("Diğer") projelerin ekran düzeni değişmez.
  const showCabinets = projectTypeKey === "BGFD";
  const showSheets = projectTypeKey === "HP_ODAKLI";

  const techFields = [
    { label: "EK", value: project.hasEk },
    { label: "OBK", value: project.hasObk },
    { label: "OBK Çekildi", value: project.obkPulled },
    { label: "Kablo Çekildi", value: project.cablePulled },
    { label: "Kazı", value: project.hasExcavation },
    { label: "Kazı Yapıldı", value: project.excavationDone },
  ];

  return (
    <div>
      <Link href="/projeler" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Projelere Dön
      </Link>

      <PageHeader
        title={project.projectName}
        description={`${project.projectCode} · ${project.location}`}
        actions={
          <>
            <PermissionGate permission="projects.update">
              <Button variant="outline" onClick={() => setEditOpen(true)}>
                <Pencil className="h-4 w-4" /> Düzenle
              </Button>
            </PermissionGate>
            <PermissionGate permission="projects.delete">
              {!project.isArchived && !project.isCancelled && project.status !== "completed" && (
                <Button variant="outline" onClick={() => void handleCancel()}><Ban className="h-4 w-4" /> İptal Et</Button>
              )}
              <ConfirmDialog
                trigger={<Button variant="destructive"><Trash2 className="h-4 w-4" /> Sil</Button>}
                title="Projeyi sil"
                description={`"${project.projectName}" projesini kalıcı olarak silmek istediğinize emin misiniz?`}
                onConfirm={handleDelete}
              />
            </PermissionGate>
          </>
        }
      />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader><CardTitle>Genel Bilgiler</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 gap-4 text-sm">
              <InfoField label="Proje Türü" value={PROJECT_TYPE_LABELS[projectTypeKey]} />
              <InfoField label="Proje Tipi" value={project.projectType} />
              <InfoField label="Durum" value={<ProjectStatusBadge status={project.status} />} />
              <InfoField label="Öncelik" value={<ProjectPriorityBadge priority={project.priority} />} />
              <InfoField label="Ekip Lideri" value={project.teamLeader ?? "Atanmadı"} />
              <InfoField label="Mevki" value={project.location} />
              <InfoField label="İlerleme" value={`${project.progressPercent ?? 0}%`} />
              <InfoField
                label={project.completedByName ? "Projeyi Bitiren Ekip Başı" : "Devam Eden Ekip Başı"}
                value={project.completedByName ?? project.currentTeamLeaderName ?? "Atanmadı"}
              />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Tarihler</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-3 gap-4 text-sm">
              <InfoField label="Başlangıç" value={formatDate(project.startDate)} />
              <InfoField label="Hedef" value={formatDate(project.targetDate)} />
              <InfoField label="Tamamlanma" value={formatDate(project.completedDate)} />
            </CardContent>
          </Card>

          <Card>
            <CardHeader><CardTitle>Teknik Aşamalar</CardTitle></CardHeader>
            <CardContent className="grid grid-cols-2 sm:grid-cols-3 gap-3">
              {techFields.map((f) => (
                <div key={f.label} className="flex items-center gap-2 text-sm">
                  {f.value ? (
                    <CheckCircle2 className="h-4 w-4 text-success shrink-0" />
                  ) : (
                    <XCircle className="h-4 w-4 text-muted-foreground/40 shrink-0" />
                  )}
                  <span className={f.value ? "text-foreground" : "text-muted-foreground"}>{f.label}</span>
                </div>
              ))}
            </CardContent>
          </Card>

          {showSheets && (
            <ProjectSheetsPanel
              projectId={params.id}
              projectTypeKey={projectTypeKey}
              onChanged={refreshProject}
            />
          )}

          {showCabinets && (
            <ProjectCabinetsPanel projectId={params.id} onChanged={refreshProject} />
          )}

          {project.notes && (
            <Card>
              <CardHeader><CardTitle>Notlar</CardTitle></CardHeader>
              <CardContent>
                <p className="text-sm text-foreground whitespace-pre-line">{project.notes}</p>
              </CardContent>
            </Card>
          )}
        </div>

        <div className="space-y-4">
          <Card>
            <CardHeader><CardTitle>İşlem Geçmişi</CardTitle></CardHeader>
            <CardContent className="space-y-2 text-sm">
              <div className="flex justify-between">
                <span className="text-muted-foreground">Oluşturuldu</span>
                <span className="text-foreground">{formatDateTime(project.createdAt)}</span>
              </div>
              <div className="flex justify-between">
                <span className="text-muted-foreground">Son Güncelleme</span>
                <span className="text-foreground">{formatDateTime(project.updatedAt)}</span>
              </div>
            </CardContent>
          </Card>
        </div>
      </div>

      <Dialog open={editOpen} onOpenChange={setEditOpen}>
        <DialogContent className="max-w-2xl">
          <DialogHeader><DialogTitle>Projeyi Düzenle</DialogTitle></DialogHeader>
          <ProjectForm defaultValues={project} onSubmit={handleUpdate} onCancel={() => setEditOpen(false)} />
        </DialogContent>
      </Dialog>
    </div>
  );
}

function InfoField({ label, value }: { label: string; value: React.ReactNode }) {
  return (
    <div>
      <p className="text-xs text-muted-foreground mb-0.5">{label}</p>
      <div className="text-foreground font-medium">{value}</div>
    </div>
  );
}
