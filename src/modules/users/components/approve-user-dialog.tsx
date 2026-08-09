"use client";

import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter } from "@/components/ui/dialog";
import { Profile, UserRole } from "@/types/auth";
import { formatDate } from "@/lib/utils";

export function ApproveUserDialog({
  profile,
  onClose,
  onApprove,
}: {
  profile: Profile;
  onClose: () => void;
  onApprove: (role: Extract<UserRole, "company_officer" | "accounting">) => Promise<void>;
}) {
  const [role, setRole] = useState<Extract<UserRole, "company_officer" | "accounting">>("company_officer");
  const [loading, setLoading] = useState(false);

  async function handleApprove() {
    setLoading(true);
    try {
      await onApprove(role);
    } finally {
      setLoading(false);
    }
  }

  return (
    <Dialog open onOpenChange={(o) => !o && onClose()}>
      <DialogContent className="max-w-sm">
        <DialogHeader>
          <DialogTitle>Kullanıcıyı Onayla</DialogTitle>
        </DialogHeader>
        <div className="text-sm space-y-1 border rounded-md p-3 bg-muted/30">
          <p className="font-medium text-foreground">{profile.firstName} {profile.lastName}</p>
          <p className="text-muted-foreground">{profile.email}</p>
          <p className="text-muted-foreground">{profile.phone}</p>
          <p className="text-muted-foreground text-xs">Kayıt: {formatDate(profile.createdAt)}</p>
        </div>

        <div className="space-y-2">
          <p className="text-sm font-medium text-foreground">Rol Seçin</p>
          <label className="flex items-center gap-2 text-sm cursor-pointer p-2 rounded-md hover:bg-accent">
            <input type="radio" checked={role === "company_officer"} onChange={() => setRole("company_officer")} />
            Şirket Görevlisi
          </label>
          <label className="flex items-center gap-2 text-sm cursor-pointer p-2 rounded-md hover:bg-accent">
            <input type="radio" checked={role === "accounting"} onChange={() => setRole("accounting")} />
            Muhasebe
          </label>
        </div>

        <DialogFooter>
          <Button variant="outline" onClick={onClose} disabled={loading}>Vazgeç</Button>
          <Button onClick={handleApprove} disabled={loading}>{loading ? "Onaylanıyor..." : "Onayla"}</Button>
        </DialogFooter>
      </DialogContent>
    </Dialog>
  );
}
