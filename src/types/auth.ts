// Rol ve yetki sistemi tipleri.
// Rol -> varsayılan görünürlük/erişim setini belirler.
// Permission -> ince taneli (fine-grained) işlem yetkilerini belirler.
// Bu ikisi kasıtlı olarak birbirinden ayrı tasarlanmıştır.

export type UserRole = "site_manager" | "company_officer" | "accounting";

export type ApprovalStatus = "pending" | "approved" | "rejected";

export interface Profile {
  id: string;
  firstName: string;
  lastName: string;
  phone: string;
  email: string;
  avatarUrl: string | null;
  role: UserRole;
  approvalStatus: ApprovalStatus;
  isActive: boolean;
  approvedBy: string | null;
  approvedAt: string | null;
  lastLoginAt: string | null;
  createdAt: string;
  updatedAt: string;
}

// Tüm permission key'leri tek bir yerde tanımlanır (string-key tabanlı, genişletilebilir).
export const PERMISSION_KEYS = [
  "projects.view",
  "projects.create",
  "projects.update",
  "projects.delete",

  "work_plans.view",
  "work_plans.create",
  "work_plans.update",
  "work_plans.delete",

  "personnel.view",
  "personnel.create",
  "personnel.update",
  "personnel.deactivate",

  "teams.view",
  "teams.create",
  "teams.update",
  "teams.delete",

  "attendance.view",
  "attendance.create",
  "attendance.update",

  "productions.view",
  "productions.update",
  "productions.delete",

  "notes.view",
  "notes.create",
  "notes.delete",

  "vehicles.view",
  "vehicles.create",
  "vehicles.update",
  "vehicles.delete",

  "inventory.view",
  "inventory.create",
  "inventory.update",
  "inventory.stock_in",
  "inventory.stock_out",

  "assignments.view",
  "assignments.create",
  "assignments.update",
  "assignments.return",

  "reports.view",

  "users.view",
  "users.approve",
  "users.permissions",
] as const;

export type PermissionKey = (typeof PERMISSION_KEYS)[number];

export interface PermissionDefinition {
  key: PermissionKey;
  module: string;
  name: string;
  description: string;
}

export type PermissionEffect = "allow" | "deny";

export interface UserPermission {
  id: string;
  userId: string;
  permissionKey: PermissionKey;
  effect: PermissionEffect;
  grantedBy: string;
  createdAt: string;
  updatedAt: string;
}

// Rol bazında varsayılan (default) yetkiler.
// site_manager tüm yetkilere otomatik sahiptir (kod içinde ayrıca da garanti edilir).
export const ROLE_DEFAULT_PERMISSIONS: Record<UserRole, PermissionKey[]> = {
  site_manager: [...PERMISSION_KEYS],
  company_officer: [
    "projects.view",
    "work_plans.view",
    "personnel.view",
    "teams.view",
    "attendance.view",
    "productions.view",
    "notes.view",
    "notes.create",
    "notes.delete",
    "vehicles.view",
    "inventory.view",
    "assignments.view",
    "reports.view",
  ],
  accounting: ["personnel.view", "attendance.view", "notes.view", "notes.create", "notes.delete"],
};

export const ROLE_LABELS: Record<UserRole, string> = {
  site_manager: "Şantiye Şefi",
  company_officer: "Şirket Görevlisi",
  accounting: "Muhasebe",
};

export const APPROVAL_STATUS_LABELS: Record<ApprovalStatus, string> = {
  pending: "Onay Bekliyor",
  approved: "Onaylandı",
  rejected: "Reddedildi",
};

// Modül -> sidebar'da hangi rollerin varsayılan olarak görebileceği eşlemesi.
// Gerçek görünürlük hasPermission() ile view yetkisine göre belirlenir;
// bu sabit yalnızca dokümantasyon/okunabilirlik amaçlıdır.
export const MODULE_VIEW_PERMISSION: Record<string, PermissionKey> = {
  dashboard: "projects.view", // dashboard herkese açık ama içerik permission'a göre daralır
  projects: "projects.view",
  work_plans: "work_plans.view",
  personnel: "personnel.view",
  teams: "teams.view",
  attendance: "attendance.view",
  productions: "productions.view",
  notes: "notes.view",
  vehicles: "vehicles.view",
  inventory: "inventory.view",
  assignments: "assignments.view",
  reports: "reports.view",
  users: "users.view",
};
