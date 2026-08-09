import {
  LayoutDashboard, FolderKanban, CalendarDays, Users, ClipboardList,
  Truck, Package, Wrench, BarChart3, UserCog, Settings, type LucideIcon,
} from "lucide-react";
import { PermissionKey } from "@/types/auth";

export interface NavItem {
  href: string;
  label: string;
  icon: LucideIcon;
  permission: PermissionKey | null; // null = herkese açık (ör. dashboard, ayarlar)
}

export const NAV_ITEMS: NavItem[] = [
  { href: "/dashboard", label: "Dashboard", icon: LayoutDashboard, permission: null },
  { href: "/projeler", label: "Projeler", icon: FolderKanban, permission: "projects.view" },
  { href: "/gunluk-is-plani", label: "Günlük İş Planı", icon: CalendarDays, permission: "work_plans.view" },
  { href: "/personel", label: "Personel", icon: Users, permission: "personnel.view" },
  { href: "/puantaj", label: "Puantaj", icon: ClipboardList, permission: "attendance.view" },
  { href: "/araclar", label: "Araçlar", icon: Truck, permission: "vehicles.view" },
  { href: "/stok", label: "Malzeme / Stok", icon: Package, permission: "inventory.view" },
  { href: "/zimmetler", label: "Zimmetler", icon: Wrench, permission: "assignments.view" },
  { href: "/raporlar", label: "Raporlar", icon: BarChart3, permission: "reports.view" },
  { href: "/kullanicilar", label: "Kullanıcılar", icon: UserCog, permission: "users.view" },
  { href: "/ayarlar", label: "Ayarlar", icon: Settings, permission: null },
];
