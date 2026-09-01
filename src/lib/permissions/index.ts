import {
  PermissionKey,
  Profile,
  ROLE_DEFAULT_PERMISSIONS,
  UserPermission,
} from "@/types/auth";

/**
 * Efektif yetki hesaplama mantığı:
 *   effective = ROLE_DEFAULT_PERMISSIONS[role]  (+)  USER_PERMISSIONS(effect=allow)
 *                                                (-)  USER_PERMISSIONS(effect=deny)
 *
 * site_manager her zaman tüm yetkilere sahiptir; user_permissions bile onu geçersiz kılamaz.
 *
 * Bu fonksiyon HEM client-side gösterim/gizleme için HEM de server/service katmanında
 * gerçek yazma işlemlerinden önce çağrılmalıdır. UI'da butonu gizlemek güvenlik
 * sağlamaz -- her mutasyon önce bu kontrolden geçmelidir. Cloudflare tarafında ise
 * aynı mantığın bir türevi RLS politikalarında (bkz. cloudflare/rls.sql) uygulanır.
 */
export function hasPermission(
  profile: Pick<Profile, "role"> | null | undefined,
  permission: PermissionKey,
  userPermissions: Pick<UserPermission, "permissionKey" | "effect">[] = []
): boolean {
  if (!profile) return false;

  // Şantiye Şefi her zaman tam yetkilidir.
  if (profile.role === "site_manager") return true;

  const explicitDeny = userPermissions.some(
    (p) => p.permissionKey === permission && p.effect === "deny"
  );
  if (explicitDeny) return false;

  const explicitAllow = userPermissions.some(
    (p) => p.permissionKey === permission && p.effect === "allow"
  );
  if (explicitAllow) return true;

  return ROLE_DEFAULT_PERMISSIONS[profile.role].includes(permission);
}

/** Birden fazla yetkiden en az birine sahip mi? */
export function hasAnyPermission(
  profile: Pick<Profile, "role"> | null | undefined,
  permissions: PermissionKey[],
  userPermissions: Pick<UserPermission, "permissionKey" | "effect">[] = []
): boolean {
  return permissions.some((p) => hasPermission(profile, p, userPermissions));
}

/** Tüm yetkilere sahip mi? */
export function hasAllPermissions(
  profile: Pick<Profile, "role"> | null | undefined,
  permissions: PermissionKey[],
  userPermissions: Pick<UserPermission, "permissionKey" | "effect">[] = []
): boolean {
  return permissions.every((p) => hasPermission(profile, p, userPermissions));
}

/** Bir kullanıcının, rolünün varsayılanına göre fazladan (allow) veya eksik (deny) verilmiş yetkilerini modül bazlı gruplu döndürür. */
export function getEffectivePermissionMap(
  profile: Pick<Profile, "role"> | null | undefined,
  allKeys: readonly PermissionKey[],
  userPermissions: Pick<UserPermission, "permissionKey" | "effect">[] = []
): Record<PermissionKey, boolean> {
  const map = {} as Record<PermissionKey, boolean>;
  for (const key of allKeys) {
    map[key] = hasPermission(profile, key, userPermissions);
  }
  return map;
}

