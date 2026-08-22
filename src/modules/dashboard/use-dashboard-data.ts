"use client";

import { useEffect, useState } from "react";
import { projectsService } from "@/services/projects.service";
import { personnelService } from "@/services/personnel.service";
import { teamsService } from "@/services/teams.service";
import { vehiclesService } from "@/services/vehicles.service";
import { inventoryService } from "@/services/inventory.service";
import { workPlansService } from "@/services/workplans.service";
import { Project, Personnel, Team, Vehicle, Material, DailyWorkPlan } from "@/types/domain";
import { daysUntil } from "@/lib/utils";

export interface DashboardData {
  projects: Project[];
  personnel: Personnel[];
  teams: Team[];
  vehicles: Vehicle[];
  materials: Material[];
  todayPlan: DailyWorkPlan | null;
  isLoading: boolean;
}

function todayStr() {
  return new Date().toISOString().slice(0, 10);
}

export function useDashboardData(): DashboardData {
  const [state, setState] = useState<Omit<DashboardData, "isLoading">>({
    projects: [],
    personnel: [],
    teams: [],
    vehicles: [],
    materials: [],
    todayPlan: null,
  });
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    let mounted = true;
    (async () => {
      const [projects, personnel, teams, vehicles, materials, todayPlan] = await Promise.all([
        projectsService.list(),
        personnelService.list(),
        teamsService.list(),
        vehiclesService.list(),
        inventoryService.listMaterials(),
        workPlansService.getByDate(todayStr()),
      ]);
      if (!mounted) return;
      setState({ projects, personnel, teams, vehicles, materials, todayPlan });
      setIsLoading(false);
    })();
    return () => {
      mounted = false;
    };
  }, []);

  return { ...state, isLoading };
}

export function criticalStockCount(materials: Material[]): number {
  return materials.filter((m) => m.stockQuantity <= m.minimumStock).length;
}

/** Muayene veya sigortası eşiğe girmiş araçlar (varsayılan 15 gün). */
export function upcomingMaintenance(vehicles: Vehicle[], withinDays = 15) {
  return vehicles.filter((v) => {
    const inspection = daysUntil(v.inspectionDate);
    const insurance = daysUntil(v.insuranceDate);
    return (inspection !== null && inspection <= withinDays) || (insurance !== null && insurance <= withinDays);
  });
}
