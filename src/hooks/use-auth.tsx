"use client";

import { createContext, useCallback, useContext, useEffect, useState, ReactNode } from "react";
import { Profile, PermissionKey, UserPermission } from "@/types/auth";
import { hasPermission as hasPermissionHelper } from "@/lib/permissions";
import { authService } from "@/services/auth.service";

interface AuthContextValue {
  profile: Profile | null;
  userPermissions: UserPermission[];
  isLoading: boolean;
  can: (permission: PermissionKey) => boolean;
  refresh: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export function AuthProvider({ children }: { children: ReactNode }) {
  const [profile, setProfile] = useState<Profile | null>(null);
  const [userPermissions, setUserPermissions] = useState<UserPermission[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  const load = useCallback(async () => {
    setIsLoading(true);
    try {
      const currentProfile = await authService.getCurrentProfile();
      setProfile(currentProfile);
      if (currentProfile) {
        const perms = await authService.getUserPermissions(currentProfile.id);
        setUserPermissions(perms);
      } else {
        setUserPermissions([]);
      }
    } finally {
      setIsLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  const can = useCallback(
    (permission: PermissionKey) => hasPermissionHelper(profile, permission, userPermissions),
    [profile, userPermissions]
  );

  return (
    <AuthContext.Provider value={{ profile, userPermissions, isLoading, can, refresh: load }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth, AuthProvider içinde kullanılmalıdır");
  return ctx;
}
