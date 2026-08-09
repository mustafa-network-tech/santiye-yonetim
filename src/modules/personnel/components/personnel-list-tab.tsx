"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { Plus, Search, Users } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Badge } from "@/components/ui/badge";
import { Skeleton } from "@/components/ui/skeleton";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Table, TableHeader, TableBody, TableRow, TableHead, TableCell } from "@/components/ui/table";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { PersonnelForm } from "@/modules/personnel/components/personnel-form";
import { emptyPersonnelValues } from "@/modules/personnel/schemas/personnel.schema";
import { personnelService } from "@/services/personnel.service";
import { teamsService } from "@/services/teams.service";
import { Personnel, Team } from "@/types/domain";
import { daysSince, formatDate } from "@/lib/utils";

export function PersonnelListTab() {
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [teams, setTeams] = useState<Team[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");
  const [statusFilter, setStatusFilter] = useState("active");
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Personnel | null>(null);

  async function load() {
    setLoading(true);
    const [p, t] = await Promise.all([personnelService.list(), teamsService.list()]);
    setPersonnel(p);
    setTeams(t);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  const teamName = (id: string | null) => teams.find((t) => t.id === id)?.name ?? "-";

  const filtered = useMemo(() => {
    return personnel.filter((p) => {
      if (statusFilter === "active" && !p.isActive) return false;
      if (statusFilter === "inactive" && p.isActive) return false;
      if (search && !`${p.firstName} ${p.lastName} ${p.position}`.toLowerCase().includes(search.toLowerCase()))
        return false;
      return true;
    });
  }, [personnel, search, statusFilter]);

  async function handleCreate(values: any) {
    try {
      await personnelService.create(values);
      toast.success("Personel eklendi.");
      setCreateOpen(false);
      load();
    } catch {
      toast.error("Personel eklenemedi.");
    }
  }

  async function handleUpdate(values: any) {
    if (!selected) return;
    try {
      await personnelService.update(selected.id, values);
      toast.success("Personel güncellendi.");
      setSelected(null);
      load();
    } catch {
      toast.error("Güncelleme başarısız.");
    }
  }

  async function handleDeactivate(id: string) {
    try {
      await personnelService.deactivate(id);
      toast.success("Personel pasife alındı.");
      load();
    } catch {
      toast.error("İşlem başarısız.");
    }
  }

  return (
    <div>
      <div className="flex flex-col sm:flex-row gap-2 mb-4 justify-between">
        <div className="flex flex-col sm:flex-row gap-2 flex-1">
          <div className="relative flex-1 max-w-sm">
            <Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
            <Input className="pl-8" placeholder="İsim veya görev ara..." value={search} onChange={(e) => setSearch(e.target.value)} />
          </div>
          <Select value={statusFilter} onValueChange={setStatusFilter}>
            <SelectTrigger className="w-full sm:w-40"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="active">Aktif</SelectItem>
              <SelectItem value="inactive">Pasif</SelectItem>
              <SelectItem value="all">Tümü</SelectItem>
            </SelectContent>
          </Select>
        </div>
        <PermissionGate permission="personnel.create">
          <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Personel Ekle</Button>
        </PermissionGate>
      </div>

      {loading ? (
        <div className="space-y-2">{Array.from({ length: 5 }).map((_, i) => <Skeleton key={i} className="h-11" />)}</div>
      ) : filtered.length === 0 ? (
        <EmptyState icon={Users} title="Personel bulunamadı" description="Arama kriterlerinizi değiştirin veya yeni personel ekleyin." />
      ) : (
        <div className="border rounded-lg overflow-hidden">
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead>Ad Soyad</TableHead>
                <TableHead>Görev</TableHead>
                <TableHead>Ekip</TableHead>
                <TableHead>Telefon</TableHead>
                <TableHead>Çalışma Süresi</TableHead>
                <TableHead>Kalan İzin</TableHead>
                <TableHead>Durum</TableHead>
                <TableHead className="w-10"></TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {filtered.map((p) => (
                <TableRow key={p.id}>
                  <TableCell className="font-medium">
                    {p.firstName} {p.lastName} {p.isTeamLeader && <Badge variant="outline" className="ml-1.5 font-normal">Lider</Badge>}
                  </TableCell>
                  <TableCell className="text-muted-foreground">{p.position}</TableCell>
                  <TableCell className="text-muted-foreground">{teamName(p.teamId)}</TableCell>
                  <TableCell className="text-muted-foreground">{p.phone}</TableCell>
                  <TableCell className="text-muted-foreground">{daysSince(p.hireDate)} gün</TableCell>
                  <TableCell className="text-muted-foreground">
                    {p.annualLeaveEntitlement - p.leaveUsed} / {p.annualLeaveEntitlement}
                  </TableCell>
                  <TableCell>
                    <Badge variant={p.isActive ? "success" : "secondary"}>{p.isActive ? "Aktif" : "Pasif"}</Badge>
                  </TableCell>
                  <TableCell>
                    <div className="flex gap-1">
                      <PermissionGate permission="personnel.update">
                        <Button size="sm" variant="ghost" onClick={() => setSelected(p)}>Düzenle</Button>
                      </PermissionGate>
                      {p.isActive && (
                        <PermissionGate permission="personnel.deactivate">
                          <Button size="sm" variant="ghost" className="text-destructive" onClick={() => handleDeactivate(p.id)}>
                            Pasife Al
                          </Button>
                        </PermissionGate>
                      )}
                    </div>
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Yeni Personel Ekle</DialogTitle></DialogHeader>
          <PersonnelForm defaultValues={emptyPersonnelValues} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-xl">
          <DialogHeader><DialogTitle>Personeli Düzenle</DialogTitle></DialogHeader>
          {selected && (
            <PersonnelForm defaultValues={selected} onSubmit={handleUpdate} onCancel={() => setSelected(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
