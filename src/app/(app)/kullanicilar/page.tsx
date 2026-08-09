"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { UserCog, Phone, Mail } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Tabs, TabsList, TabsTrigger, TabsContent } from "@/components/ui/tabs";
import { PageHeader } from "@/components/shared/page-header";
import { EmptyState } from "@/components/shared/empty-state";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { ApproveUserDialog } from "@/modules/users/components/approve-user-dialog";
import { authService } from "@/services/auth.service";
import { Profile, ROLE_LABELS, UserRole } from "@/types/auth";
import { formatDate } from "@/lib/utils";
import { useAuth } from "@/hooks/use-auth";

export default function KullanicilarPage() {
  const { profile: currentUser, refresh } = useAuth();
  const [profiles, setProfiles] = useState<Profile[]>([]);
  const [loading, setLoading] = useState(true);
  const [approveTarget, setApproveTarget] = useState<Profile | null>(null);

  async function load() {
    setLoading(true);
    setProfiles(await authService.listProfiles());
    setLoading(false);
  }
  useEffect(() => { load(); }, []);

  const pending = useMemo(() => profiles.filter((p) => p.approvalStatus === "pending"), [profiles]);
  const active = useMemo(() => profiles.filter((p) => p.approvalStatus === "approved" && p.isActive), [profiles]);
  const inactive = useMemo(
    () => profiles.filter((p) => p.approvalStatus === "rejected" || (p.approvalStatus === "approved" && !p.isActive)),
    [profiles]
  );

  async function handleApprove(role: Extract<UserRole, "company_officer" | "accounting">) {
    if (!approveTarget || !currentUser) return;
    try {
      await authService.approveUser(approveTarget.id, role, currentUser.id);
      toast.success(`${approveTarget.firstName} ${approveTarget.lastName} onaylandı.`);
      setApproveTarget(null);
      load();
    } catch {
      toast.error("Onaylama başarısız.");
    }
  }

  async function handleReject(id: string) {
    try {
      await authService.rejectUser(id);
      toast.success("Kullanıcı reddedildi.");
      load();
    } catch {
      toast.error("İşlem başarısız.");
    }
  }

  async function handleToggleActive(id: string, isActive: boolean) {
    try {
      await authService.setActiveStatus(id, isActive);
      toast.success(isActive ? "Kullanıcı aktifleştirildi." : "Kullanıcı pasife alındı.");
      load();
    } catch {
      toast.error("İşlem başarısız.");
    }
  }

  return (
    <div>
      <PageHeader title="Kullanıcı Yönetimi" description="Kullanıcı onayları, roller ve yetkiler" />

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 3 }).map((_, i) => <Skeleton key={i} className="h-20" />)}</div>
      ) : (
        <Tabs defaultValue="pending">
          <TabsList>
            <TabsTrigger value="pending">Onay Bekleyenler ({pending.length})</TabsTrigger>
            <TabsTrigger value="active">Aktif Kullanıcılar ({active.length})</TabsTrigger>
            <TabsTrigger value="inactive">Pasif Kullanıcılar ({inactive.length})</TabsTrigger>
          </TabsList>

          <TabsContent value="pending">
            {pending.length === 0 ? (
              <EmptyState icon={UserCog} title="Onay bekleyen kullanıcı yok" />
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                {pending.map((p) => (
                  <Card key={p.id}>
                    <CardContent className="pt-4 space-y-2">
                      <p className="font-medium text-foreground">{p.firstName} {p.lastName}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1"><Mail className="h-3 w-3" /> {p.email}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1"><Phone className="h-3 w-3" /> {p.phone}</p>
                      <p className="text-xs text-muted-foreground">Kayıt: {formatDate(p.createdAt)}</p>
                      <div className="flex gap-2 pt-2">
                        <Button size="sm" onClick={() => setApproveTarget(p)}>Onayla</Button>
                        <ConfirmDialog
                          trigger={<Button size="sm" variant="outline" className="text-destructive">Reddet</Button>}
                          title="Kullanıcıyı reddet"
                          description={`${p.firstName} ${p.lastName} adlı kullanıcının kaydını reddetmek istediğinize emin misiniz?`}
                          onConfirm={() => handleReject(p.id)}
                        />
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
            )}
          </TabsContent>

          <TabsContent value="active">
            <UserTable
              users={active}
              onToggleActive={(id) => handleToggleActive(id, false)}
              toggleLabel="Pasife Al"
            />
          </TabsContent>

          <TabsContent value="inactive">
            <UserTable
              users={inactive}
              onToggleActive={(id) => handleToggleActive(id, true)}
              toggleLabel="Aktifleştir"
            />
          </TabsContent>
        </Tabs>
      )}

      {approveTarget && (
        <ApproveUserDialog profile={approveTarget} onClose={() => setApproveTarget(null)} onApprove={handleApprove} />
      )}
    </div>
  );
}

function UserTable({ users, onToggleActive, toggleLabel }: { users: Profile[]; onToggleActive: (id: string) => void; toggleLabel: string }) {
  if (users.length === 0) return <EmptyState icon={UserCog} title="Kullanıcı bulunamadı" />;
  return (
    <div className="border rounded-lg divide-y">
      {users.map((u) => (
        <div key={u.id} className="flex items-center justify-between p-3 flex-wrap gap-2">
          <div>
            <p className="text-sm font-medium text-foreground">{u.firstName} {u.lastName}</p>
            <p className="text-xs text-muted-foreground">{u.email} · Son giriş: {u.lastLoginAt ? formatDate(u.lastLoginAt) : "-"}</p>
          </div>
          <div className="flex items-center gap-2">
            <Badge variant="outline">{ROLE_LABELS[u.role]}</Badge>
            {u.role !== "site_manager" && (
              <Link href={`/kullanicilar/${u.id}`}>
                <Button size="sm" variant="ghost">Yetkiler</Button>
              </Link>
            )}
            {u.role !== "site_manager" && (
              <Button size="sm" variant="ghost" className="text-destructive" onClick={() => onToggleActive(u.id)}>
                {toggleLabel}
              </Button>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}
