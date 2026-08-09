"use client";

import { useEffect, useState } from "react";
import { useParams, useRouter } from "next/navigation";
import Link from "next/link";
import { ArrowLeft, Save } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionMatrix } from "@/modules/users/components/permission-matrix";
import { authService } from "@/services/auth.service";
import { getEffectivePermissionMap } from "@/lib/permissions";
import { PERMISSION_KEYS, PermissionKey, Profile, ROLE_DEFAULT_PERMISSIONS, ROLE_LABELS } from "@/types/auth";
import { useAuth } from "@/hooks/use-auth";

export default function KullaniciYetkileriPage() {
  const params = useParams<{ id: string }>();
  const router = useRouter();
  const { profile: currentUser } = useAuth();
  const [target, setTarget] = useState<Profile | null>(null);
  const [permMap, setPermMap] = useState<Record<PermissionKey, boolean>>({} as Record<PermissionKey, boolean>);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);

  async function load() {
    setLoading(true);
    const profiles = await authService.listProfiles();
    const found = profiles.find((p) => p.id === params.id) ?? null;
    setTarget(found);
    if (found) {
      const userPerms = await authService.getUserPermissions(found.id);
      setPermMap(getEffectivePermissionMap(found, PERMISSION_KEYS, userPerms));
    }
    setLoading(false);
  }

  useEffect(() => {
    load();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [params.id]);

  function handleChange(key: PermissionKey, checked: boolean) {
    setPermMap((prev) => ({ ...prev, [key]: checked }));
  }

  async function handleSave() {
    if (!target || !currentUser) return;
    setSaving(true);
    try {
      const defaults = ROLE_DEFAULT_PERMISSIONS[target.role];
      // Yalnızca varsayılandan sapan (deviate eden) permission'lar user_permissions'a yazılır.
      const overrides: { permissionKey: string; effect: "allow" | "deny" }[] = [];
      for (const key of PERMISSION_KEYS) {
        const isDefault = defaults.includes(key);
        const isChecked = !!permMap[key];
        if (isDefault && !isChecked) overrides.push({ permissionKey: key, effect: "deny" });
        if (!isDefault && isChecked) overrides.push({ permissionKey: key, effect: "allow" });
      }
      await authService.setUserPermissions(target.id, overrides, currentUser.id);
      toast.success("Yetkiler kaydedildi.");
      load();
    } catch {
      toast.error("Kaydetme başarısız.");
    } finally {
      setSaving(false);
    }
  }

  if (loading) return <div className="space-y-4"><Skeleton className="h-8 w-64" /><Skeleton className="h-96" /></div>;
  if (!target) return <p className="text-sm text-muted-foreground">Kullanıcı bulunamadı.</p>;

  return (
    <div>
      <Link href="/kullanicilar" className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground mb-3">
        <ArrowLeft className="h-3.5 w-3.5" /> Kullanıcılara Dön
      </Link>

      <PageHeader
        title={`${target.firstName} ${target.lastName}`}
        description={target.email}
        actions={
          <Button onClick={handleSave} disabled={saving}>
            <Save className="h-4 w-4" /> {saving ? "Kaydediliyor..." : "Yetkileri Kaydet"}
          </Button>
        }
      />

      <div className="flex items-center gap-2 mb-6">
        <Badge variant="outline">{ROLE_LABELS[target.role]}</Badge>
        <span className="text-xs text-muted-foreground">
          Rol değiştirmek için kullanıcıyı yeniden onaylamanız gerekir (Onay Bekleyenler sekmesi).
        </span>
      </div>

      <Card>
        <CardHeader>
          <CardTitle>Yetkiler</CardTitle>
        </CardHeader>
        <CardContent>
          <PermissionMatrix value={permMap} onChange={handleChange} />
        </CardContent>
      </Card>
    </div>
  );
}
