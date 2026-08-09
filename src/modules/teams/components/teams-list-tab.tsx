"use client";

import { useEffect, useState } from "react";
import { Plus, UsersRound, Phone } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";
import { Skeleton } from "@/components/ui/skeleton";
import { Dialog, DialogContent, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { EmptyState } from "@/components/shared/empty-state";
import { PermissionGate } from "@/components/shared/permission-gate";
import { TeamForm, emptyTeamValues, TeamFormValues } from "@/modules/teams/components/team-form";
import { teamsService } from "@/services/teams.service";
import { personnelService } from "@/services/personnel.service";
import { Team, Personnel, TEAM_TYPE_LABELS } from "@/types/domain";

export function TeamsListTab() {
  const [teams, setTeams] = useState<Team[]>([]);
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [loading, setLoading] = useState(true);
  const [createOpen, setCreateOpen] = useState(false);
  const [selected, setSelected] = useState<Team | null>(null);

  async function load() {
    setLoading(true);
    const [t, p] = await Promise.all([teamsService.list(), personnelService.list()]);
    setTeams(t);
    setPersonnel(p);
    setLoading(false);
  }

  useEffect(() => {
    load();
  }, []);

  async function handleCreate(values: TeamFormValues) {
    try {
      await teamsService.create(values);
      toast.success("Ekip oluşturuldu.");
      setCreateOpen(false);
      load();
    } catch {
      toast.error("Ekip oluşturulamadı.");
    }
  }

  async function handleUpdate(values: TeamFormValues) {
    if (!selected) return;
    try {
      await teamsService.update(selected.id, values);
      toast.success("Ekip güncellendi.");
      setSelected(null);
      load();
    } catch {
      toast.error("Güncelleme başarısız.");
    }
  }

  const memberOf = (id: string) => personnel.find((p) => p.id === id);

  return (
    <div>
      <div className="flex justify-end mb-4">
        <PermissionGate permission="teams.create">
          <Button onClick={() => setCreateOpen(true)}><Plus className="h-4 w-4" /> Yeni Ekip</Button>
        </PermissionGate>
      </div>

      {loading ? (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {Array.from({ length: 4 }).map((_, i) => <Skeleton key={i} className="h-40" />)}
        </div>
      ) : teams.length === 0 ? (
        <EmptyState icon={UsersRound} title="Ekip bulunamadı" description="Henüz bir ekip oluşturulmamış." />
      ) : (
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
          {teams.map((team) => {
            const leader = team.leaderId ? memberOf(team.leaderId) : null;
            return (
              <Card key={team.id}>
                <CardHeader className="pb-2">
                  <div className="flex items-center justify-between">
                    <CardTitle>{team.name}</CardTitle>
                    <Badge variant={team.isActive ? "success" : "secondary"}>
                      {team.isActive ? "Aktif" : "Pasif"}
                    </Badge>
                  </div>
                  <Badge variant="outline" className="w-fit font-normal">{TEAM_TYPE_LABELS[team.teamType]}</Badge>
                </CardHeader>
                <CardContent className="space-y-2">
                  {leader && (
                    <div className="border-b pb-2 mb-2">
                      <p className="text-sm font-medium text-foreground">{leader.firstName} {leader.lastName}</p>
                      <p className="text-xs text-muted-foreground flex items-center gap-1">
                        <Phone className="h-3 w-3" /> {team.phone ?? leader.phone}
                      </p>
                    </div>
                  )}
                  <p className="text-xs text-muted-foreground mb-1">{team.memberIds.length} üye</p>
                  <div className="flex flex-wrap gap-1">
                    {team.memberIds.slice(0, 4).map((id) => {
                      const m = memberOf(id);
                      return m ? (
                        <Badge key={id} variant="secondary" className="font-normal">{m.firstName} {m.lastName}</Badge>
                      ) : null;
                    })}
                    {team.memberIds.length > 4 && (
                      <Badge variant="secondary" className="font-normal">+{team.memberIds.length - 4}</Badge>
                    )}
                  </div>
                  <PermissionGate permission="teams.update">
                    <Button size="sm" variant="outline" className="w-full mt-2" onClick={() => setSelected(team)}>
                      Düzenle
                    </Button>
                  </PermissionGate>
                </CardContent>
              </Card>
            );
          })}
        </div>
      )}

      <Dialog open={createOpen} onOpenChange={setCreateOpen}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Yeni Ekip Oluştur</DialogTitle></DialogHeader>
          <TeamForm defaultValues={emptyTeamValues} onSubmit={handleCreate} onCancel={() => setCreateOpen(false)} />
        </DialogContent>
      </Dialog>

      <Dialog open={!!selected} onOpenChange={(o) => !o && setSelected(null)}>
        <DialogContent className="max-w-lg">
          <DialogHeader><DialogTitle>Ekibi Düzenle</DialogTitle></DialogHeader>
          {selected && (
            <TeamForm defaultValues={selected} onSubmit={handleUpdate} onCancel={() => setSelected(null)} />
          )}
        </DialogContent>
      </Dialog>
    </div>
  );
}
