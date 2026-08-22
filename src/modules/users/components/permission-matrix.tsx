"use client";

import { Checkbox } from "@/components/ui/checkbox";
import { PermissionKey, PERMISSION_KEYS } from "@/types/auth";

// Modül bazlı gruplama + Türkçe etiketler. Yeni bir permission eklendiğinde
// yalnızca burası ve types/auth.ts güncellenmesi yeterlidir (genişletilebilir tasarım).
const PERMISSION_GROUPS: { module: string; label: string; keys: { key: PermissionKey; label: string }[] }[] = [
  {
    module: "projects", label: "PROJELER",
    keys: [
      { key: "projects.view", label: "Görüntüle" },
      { key: "projects.create", label: "Ekle" },
      { key: "projects.update", label: "Düzenle" },
      { key: "projects.delete", label: "Sil" },
    ],
  },
  {
    module: "work_plans", label: "GÜNLÜK İŞ PLANI",
    keys: [
      { key: "work_plans.view", label: "Görüntüle" },
      { key: "work_plans.create", label: "Oluştur" },
      { key: "work_plans.update", label: "Düzenle" },
      { key: "work_plans.delete", label: "Sil" },
    ],
  },
  {
    module: "personnel", label: "PERSONEL",
    keys: [
      { key: "personnel.view", label: "Görüntüle" },
      { key: "personnel.create", label: "Ekle" },
      { key: "personnel.update", label: "Düzenle" },
      { key: "personnel.deactivate", label: "Pasife Al" },
    ],
  },
  {
    module: "teams", label: "EKİPLER",
    keys: [
      { key: "teams.view", label: "Görüntüle" },
      { key: "teams.create", label: "Ekle" },
      { key: "teams.update", label: "Düzenle" },
      { key: "teams.delete", label: "Sil" },
    ],
  },
  {
    module: "attendance", label: "PUANTAJ",
    keys: [
      { key: "attendance.view", label: "Görüntüle" },
      { key: "attendance.create", label: "Oluştur" },
      { key: "attendance.update", label: "Düzenle" },
    ],
  },
  {
    module: "productions", label: "İMALATLAR",
    keys: [
      { key: "productions.view", label: "Görüntüle" },
      { key: "productions.update", label: "Ekle / Düzenle" },
      { key: "productions.delete", label: "Sil" },
    ],
  },
  {
    module: "notes", label: "PAYLAŞILAN NOTLAR",
    keys: [
      { key: "notes.view", label: "Görüntüle" },
      { key: "notes.create", label: "Ekle" },
      { key: "notes.delete", label: "Kendi Notunu Sil" },
    ],
  },
  {
    module: "vehicles", label: "ARAÇLAR",
    keys: [
      { key: "vehicles.view", label: "Görüntüle" },
      { key: "vehicles.create", label: "Ekle" },
      { key: "vehicles.update", label: "Düzenle" },
      { key: "vehicles.delete", label: "Sil" },
    ],
  },
  {
    module: "inventory", label: "MALZEME / STOK",
    keys: [
      { key: "inventory.view", label: "Görüntüle" },
      { key: "inventory.create", label: "Ekle" },
      { key: "inventory.update", label: "Düzenle" },
      { key: "inventory.stock_in", label: "Stok Girişi" },
      { key: "inventory.stock_out", label: "Stok Çıkışı" },
    ],
  },
  {
    module: "assignments", label: "ZİMMETLER",
    keys: [
      { key: "assignments.view", label: "Görüntüle" },
      { key: "assignments.create", label: "Ekle" },
      { key: "assignments.update", label: "Düzenle" },
      { key: "assignments.return", label: "İade Al" },
    ],
  },
  {
    module: "reports", label: "RAPORLAR",
    keys: [{ key: "reports.view", label: "Görüntüle" }],
  },
  {
    module: "users", label: "KULLANICI YÖNETİMİ",
    keys: [
      { key: "users.view", label: "Görüntüle" },
      { key: "users.approve", label: "Onayla" },
      { key: "users.permissions", label: "Yetki Yönet" },
    ],
  },
];

export function PermissionMatrix({
  value,
  onChange,
  readOnly = false,
}: {
  value: Record<PermissionKey, boolean>;
  onChange?: (key: PermissionKey, checked: boolean) => void;
  readOnly?: boolean;
}) {
  return (
    <div className="space-y-4">
      {PERMISSION_GROUPS.map((group) => (
        <div key={group.module} className="border rounded-md p-3">
          <p className="text-xs font-semibold text-muted-foreground mb-2 tracking-wide">{group.label}</p>
          <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
            {group.keys.map(({ key, label }) => (
              <label
                key={key}
                className={`flex items-center gap-2 text-sm ${readOnly ? "" : "cursor-pointer"} text-foreground`}
              >
                <Checkbox
                  checked={!!value[key]}
                  disabled={readOnly}
                  onCheckedChange={(checked) => onChange?.(key, !!checked)}
                />
                {label}
              </label>
            ))}
          </div>
        </div>
      ))}
    </div>
  );
}

export { PERMISSION_GROUPS };
