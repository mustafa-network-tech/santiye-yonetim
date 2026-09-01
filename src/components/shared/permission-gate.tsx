"use client";

import { ReactNode } from "react";
import { PermissionKey } from "@/types/auth";
import { useAuth } from "@/hooks/use-auth";

/**
 * Bir UI parçasını (buton, aksiyon vb.) yalnızca kullanıcı gerekli yetkiye
 * sahipse render eder. Butonu gizlemek tek başına güvenlik önlemi DEĞİLDİR --
 * her mutasyon çağrısı öncesi service katmanında da hasPermission() ile
 * kontrol edilmeli, ayrıca Cloudflare RLS aynı mantığı uygulamalıdır.
 */
export function PermissionGate({
  permission,
  fallback = null,
  children,
}: {
  permission: PermissionKey;
  fallback?: ReactNode;
  children: ReactNode;
}) {
  const { can } = useAuth();
  if (!can(permission)) return <>{fallback}</>;
  return <>{children}</>;
}

