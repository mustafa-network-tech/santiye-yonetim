"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import {
  FolderKanban, CheckCircle2, Clock, Users, UsersRound, Truck,
  PackageX, CalendarCheck, AlertTriangle, ArrowUpRight,
} from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { projectsService } from "@/services/projects.service";
import { personnelService } from "@/services/personnel.service";
import { teamsService } from "@/services/teams.service";
import { vehiclesService } from "@/services/vehicles.service";
import { inventoryService } from "@/services/inventory.service";
import { workPlansService } from "@/services/workplans.service";
import { Project, ProjectCategory, PROJECT_CATEGORY_LABELS, PROJECT_STATUS_LABELS, Material, Vehicle } from "@/types/domain";
import { VehicleDocumentAlert, VEHICLE_DOCUMENT_LABELS } from "@/types/phase5";
import { formatDate } from "@/lib/utils";

interface DashboardData {
  projects: Project[];
  personnelCount: number;
  activePersonnelCount: number;
  teamCount: number;
  vehicleCount: number;
  materials: Material[];
  vehicles: Vehicle[];
  vehicleAlerts: VehicleDocumentAlert[];
  todayTeamCount: number;
}

const CATEGORIES: ProjectCategory[] = ["BF", "GF", "Kurumsal"];

/** Muayene ve sigorta uyarı eşiği (gün). */
const VEHICLE_ALERT_WINDOW_DAYS = 15;

export default function DashboardPage() {
  const [data, setData] = useState<DashboardData | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    async function load() {
      setLoading(true);
      const today = new Date().toISOString().slice(0, 10);
      const [projects, personnel, teams, vehicles, materials, todayPlan, vehicleAlerts] = await Promise.all([
        projectsService.list(),
        personnelService.list(),
        teamsService.list(),
        vehiclesService.list(),
        inventoryService.listMaterials(),
        workPlansService.getByDate(today),
        vehiclesService.listDocumentAlerts(VEHICLE_ALERT_WINDOW_DAYS),
      ]);
      setData({
        projects,
        personnelCount: personnel.length,
        activePersonnelCount: personnel.filter((p) => p.isActive).length,
        teamCount: teams.filter((t) => t.isActive).length,
        vehicleCount: vehicles.filter((v) => v.isActive).length,
        materials,
        vehicles,
        vehicleAlerts,
        todayTeamCount: todayPlan?.entries.length ?? 0,
      });
      setLoading(false);
    }
    load();
  }, []);

  if (loading || !data) return <DashboardSkeleton />;

  const activeProjects = data.projects.filter((p) => p.status === "in_progress" || p.status === "priority");
  const completedProjects = data.projects.filter((p) => p.status === "completed");
  const waitingProjects = data.projects.filter((p) => p.status === "waiting" || p.status === "excavation_permit_pending");
  const criticalMaterials = data.materials.filter((m) => m.stockQuantity < m.minimumStock);
  const vehicleAlerts = data.vehicleAlerts;

  const summaryCards = [
    { label: "Toplam Aktif Proje", value: activeProjects.length, icon: FolderKanban, href: "/projeler" },
    { label: "Tamamlanan Proje", value: completedProjects.length, icon: CheckCircle2, href: "/projeler" },
    { label: "Bekleyen Proje", value: waitingProjects.length, icon: Clock, href: "/projeler" },
    { label: "Aktif Personel", value: data.activePersonnelCount, icon: Users, href: "/personel" },
    { label: "Aktif Ekip", value: data.teamCount, icon: UsersRound, href: "/personel" },
    { label: "Araç Sayısı", value: data.vehicleCount, icon: Truck, href: "/araclar" },
    { label: "Kritik Stok", value: criticalMaterials.length, icon: PackageX, href: "/stok", alert: criticalMaterials.length > 0 },
    { label: "Bugün Sahadaki Ekip", value: data.todayTeamCount, icon: CalendarCheck, href: "/gunluk-is-plani" },
  ];

  return (
    <div>
      <PageHeader title="Dashboard" description="Şantiye operasyonlarına genel bakış" />

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
        {summaryCards.map((card) => (
          <Link key={card.label} href={card.href}>
            <Card className="hover:border-primary/40 transition-colors h-full">
              <CardContent className="pt-5">
                <div className="flex items-start justify-between">
                  <div>
                    <p className="text-2xl font-semibold text-foreground">{card.value}</p>
                    <p className="text-xs text-muted-foreground mt-1 leading-tight">{card.label}</p>
                  </div>
                  <div
                    className={`flex h-8 w-8 items-center justify-center rounded-md shrink-0 ${
                      card.alert ? "bg-destructive/10 text-destructive" : "bg-primary/10 text-primary"
                    }`}
                  >
                    <card.icon className="h-4 w-4" />
                  </div>
                </div>
              </CardContent>
            </Card>
          </Link>
        ))}
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4 mb-6">
        <Card className="lg:col-span-2">
          <CardHeader>
            <CardTitle>Kategori Bazlı Proje Durumu</CardTitle>
          </CardHeader>
          <CardContent className="space-y-4">
            {CATEGORIES.map((cat) => {
              const catProjects = data.projects.filter((p) => p.category === cat);
              const statusCounts = catProjects.reduce<Record<string, number>>((acc, p) => {
                acc[p.status] = (acc[p.status] ?? 0) + 1;
                return acc;
              }, {});
              return (
                <div key={cat} className="border rounded-md p-3">
                  <div className="flex items-center justify-between mb-2">
                    <p className="text-sm font-medium text-foreground">{PROJECT_CATEGORY_LABELS[cat]}</p>
                    <span className="text-xs text-muted-foreground">{catProjects.length} proje</span>
                  </div>
                  <div className="flex flex-wrap gap-1.5">
                    {Object.entries(statusCounts).length === 0 && (
                      <span className="text-xs text-muted-foreground">Bu kategoride proje yok</span>
                    )}
                    {Object.entries(statusCounts).map(([status, count]) => (
                      <Badge key={status} variant="secondary" className="font-normal">
                        {PROJECT_STATUS_LABELS[status as keyof typeof PROJECT_STATUS_LABELS]}: {count}
                      </Badge>
                    ))}
                  </div>
                </div>
              );
            })}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <AlertTriangle className="h-4 w-4 text-destructive" /> Kritik Stok Uyarıları
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {criticalMaterials.length === 0 && (
              <p className="text-sm text-muted-foreground">Kritik seviyede malzeme yok.</p>
            )}
            {criticalMaterials.slice(0, 5).map((m) => (
              <div key={m.id} className="flex items-center justify-between text-sm border-b pb-2 last:border-0 last:pb-0">
                <span className="text-foreground truncate mr-2">{m.materialName}</span>
                <Badge variant="destructive" className="shrink-0">
                  {m.stockQuantity} / {m.minimumStock}
                </Badge>
              </div>
            ))}
            {criticalMaterials.length > 0 && (
              <Link href="/stok" className="text-xs text-primary hover:underline flex items-center gap-1 mt-2">
                Tümünü gör <ArrowUpRight className="h-3 w-3" />
              </Link>
            )}
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Son Aktiviteler</CardTitle>
          </CardHeader>
          <CardContent className="space-y-3">
            {data.projects.slice(0, 5).map((p) => (
              <div key={p.id} className="flex items-center justify-between text-sm border-b pb-2 last:border-0 last:pb-0">
                <div className="min-w-0">
                  <p className="text-foreground truncate">{p.projectName}</p>
                  <p className="text-xs text-muted-foreground">{formatDate(p.updatedAt)} güncellendi</p>
                </div>
                <Badge variant="outline" className="shrink-0 ml-2">
                  {PROJECT_STATUS_LABELS[p.status]}
                </Badge>
              </div>
            ))}
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle className="flex items-center gap-1.5">
              <Truck className="h-4 w-4 text-warning" /> Araç Muayene / Sigorta Uyarıları
            </CardTitle>
          </CardHeader>
          <CardContent className="space-y-2">
            {vehicleAlerts.length === 0 && (
              <p className="text-sm text-muted-foreground">
                Önümüzdeki {VEHICLE_ALERT_WINDOW_DAYS} gün içinde muayene veya sigorta yenilemesi bulunmuyor.
              </p>
            )}
            {vehicleAlerts.map((alert) => (
              <div key={`${alert.vehicleId}-${alert.documentType}`} className="flex items-center justify-between text-sm border-b pb-2 last:border-0 last:pb-0">
                <span className="text-foreground truncate mr-2">{alert.plate} · {VEHICLE_DOCUMENT_LABELS[alert.documentType]}</span>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="text-xs text-muted-foreground">{formatDate(alert.dueDate)}</span>
                  <Badge variant={alert.daysLeft < 0 ? "destructive" : "warning"}>
                    {alert.daysLeft < 0 ? `${Math.abs(alert.daysLeft)} gün geçti` : `${alert.daysLeft} gün`}
                  </Badge>
                </div>
              </div>
            ))}
            {vehicleAlerts.length > 0 && (
              <Link href="/araclar" className="text-xs text-primary hover:underline flex items-center gap-1 mt-2">
                Tümünü gör <ArrowUpRight className="h-3 w-3" />
              </Link>
            )}
          </CardContent>
        </Card>
      </div>
    </div>
  );
}

function DashboardSkeleton() {
  return (
    <div>
      <Skeleton className="h-6 w-40 mb-6" />
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 mb-6">
        {Array.from({ length: 8 }).map((_, i) => (
          <Skeleton key={i} className="h-24" />
        ))}
      </div>
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Skeleton className="h-64 lg:col-span-2" />
        <Skeleton className="h-64" />
      </div>
    </div>
  );
}
