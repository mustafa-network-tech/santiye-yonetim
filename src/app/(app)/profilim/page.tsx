"use client";

import { useEffect, useState } from "react";
import { useForm } from "react-hook-form";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionMatrix } from "@/modules/users/components/permission-matrix";
import { authService } from "@/services/auth.service";
import { getEffectivePermissionMap } from "@/lib/permissions";
import { APPROVAL_STATUS_LABELS, PERMISSION_KEYS, PermissionKey, ROLE_LABELS } from "@/types/auth";
import { useAuth } from "@/hooks/use-auth";
import { initials, formatDate, formatDateTime } from "@/lib/utils";

interface ProfileFormValues {
  firstName: string;
  lastName: string;
  phone: string;
}

export default function ProfilimPage() {
  const { profile, userPermissions, refresh } = useAuth();
  const [saving, setSaving] = useState(false);
  const [uploadingAvatar, setUploadingAvatar] = useState(false);
  const [avatarUrl, setAvatarUrl] = useState<string | null>(null);
  const [permMap, setPermMap] = useState<Record<PermissionKey, boolean>>({} as Record<PermissionKey, boolean>);

  const { register, handleSubmit, reset } = useForm<ProfileFormValues>({
    defaultValues: { firstName: "", lastName: "", phone: "" },
  });

  useEffect(() => {
    if (profile) {
      reset({ firstName: profile.firstName, lastName: profile.lastName, phone: profile.phone });
      setPermMap(getEffectivePermissionMap(profile, PERMISSION_KEYS, userPermissions));
    }
  }, [profile, userPermissions, reset]);

  useEffect(() => {
    let active = true;
    if (!profile?.avatarUrl) {
      setAvatarUrl(null);
      return;
    }
    authService.getAvatarUrl(profile.avatarUrl)
      .then((url) => { if (active) setAvatarUrl(url); })
      .catch(() => { if (active) setAvatarUrl(null); });
    return () => { active = false; };
  }, [profile?.avatarUrl]);

  async function handleAvatarChange(file: File | undefined) {
    if (!profile || !file) return;
    setUploadingAvatar(true);
    try {
      const path = await authService.uploadOwnAvatar(profile.id, file);
      setAvatarUrl(await authService.getAvatarUrl(path));
      await refresh();
      toast.success("Profil fotoğrafı güncellendi.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Profil fotoğrafı yüklenemedi.");
    } finally {
      setUploadingAvatar(false);
    }
  }

  async function onSubmit(values: ProfileFormValues) {
    if (!profile) return;
    setSaving(true);
    try {
      await authService.updateOwnProfile(profile.id, values);
      toast.success("Profil güncellendi.");
      await refresh();
    } catch {
      toast.error("Güncelleme başarısız.");
    } finally {
      setSaving(false);
    }
  }

  if (!profile) return <Skeleton className="h-96" />;

  return (
    <div>
      <PageHeader title="Profilim" description="Kişisel bilgilerinizi görüntüleyin ve güncelleyin" />

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-4">
        <Card className="lg:col-span-1">
          <CardContent className="pt-6 flex flex-col items-center text-center">
            <Avatar className="h-20 w-20 mb-3">
              {avatarUrl && <AvatarImage src={avatarUrl} alt={`${profile.firstName} ${profile.lastName}`} />}
              <AvatarFallback className="bg-primary/10 text-primary text-xl">
                {initials(profile.firstName, profile.lastName)}
              </AvatarFallback>
            </Avatar>
            <Label className="mb-3 cursor-pointer">
              <Input
                className="hidden"
                type="file"
                accept="image/jpeg,image/png,image/webp"
                disabled={uploadingAvatar}
                onChange={(event) => handleAvatarChange(event.target.files?.[0])}
              />
              <span className="text-xs text-primary hover:underline">
                {uploadingAvatar ? "Yükleniyor..." : "Profil fotoğrafını değiştir"}
              </span>
            </Label>
            <p className="font-semibold text-foreground">{profile.firstName} {profile.lastName}</p>
            <Badge variant="outline" className="mt-1.5">{ROLE_LABELS[profile.role]}</Badge>

            <div className="w-full text-left mt-6 space-y-2 text-sm">
              <div className="flex justify-between"><span className="text-muted-foreground">Hesap Durumu</span><span className="text-foreground">{APPROVAL_STATUS_LABELS[profile.approvalStatus]}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Kayıt Tarihi</span><span className="text-foreground">{formatDate(profile.createdAt)}</span></div>
              <div className="flex justify-between"><span className="text-muted-foreground">Son Giriş</span><span className="text-foreground">{formatDateTime(profile.lastLoginAt)}</span></div>
            </div>
          </CardContent>
        </Card>

        <div className="lg:col-span-2 space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Bilgilerim</CardTitle>
              <CardDescription>Rolünüzü ve yetkilerinizi yalnızca Şantiye Şefi değiştirebilir.</CardDescription>
            </CardHeader>
            <CardContent>
              <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
                <div className="grid grid-cols-2 gap-3">
                  <div className="space-y-1.5"><Label>Ad</Label><Input {...register("firstName", { required: true })} /></div>
                  <div className="space-y-1.5"><Label>Soyad</Label><Input {...register("lastName", { required: true })} /></div>
                </div>
                <div className="space-y-1.5"><Label>Telefon</Label><Input {...register("phone", { required: true })} /></div>
                <div className="space-y-1.5">
                  <Label>E-posta</Label>
                  <Input value={profile.email} disabled />
                  <p className="text-xs text-muted-foreground">E-posta değişikliği için sistem yöneticisiyle iletişime geçin.</p>
                </div>
                <Button type="submit" disabled={saving}>{saving ? "Kaydediliyor..." : "Kaydet"}</Button>
              </form>
            </CardContent>
          </Card>

          <Card>
            <CardHeader>
              <CardTitle>Hesabımın Yetkileri</CardTitle>
              <CardDescription>Bu yetkiler yalnızca görüntülenebilir, değiştirmek için Şantiye Şefi ile iletişime geçin.</CardDescription>
            </CardHeader>
            <CardContent>
              <PermissionMatrix value={permMap} readOnly />
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
}
