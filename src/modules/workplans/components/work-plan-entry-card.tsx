"use client";

import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Team, Personnel, Vehicle, Project, DailyWorkPlanTeamEntry } from "@/types/domain";
import { initials } from "@/lib/utils";
import { Avatar, AvatarFallback } from "@/components/ui/avatar";

export function WorkPlanEntryCard({
  entry,
  teams,
  personnel,
  vehicles,
  projects,
  onChange,
  onRemove,
}: {
  entry: Omit<DailyWorkPlanTeamEntry, "id">;
  teams: Team[];
  personnel: Personnel[];
  vehicles: Vehicle[];
  projects: Project[];
  onChange: (entry: Omit<DailyWorkPlanTeamEntry, "id">) => void;
  onRemove: () => void;
}) {
  const team = teams.find((t) => t.id === entry.teamId);
  const leader = team?.leaderId ? personnel.find((p) => p.id === team.leaderId) : null;
  const members = (team?.memberIds ?? [])
    .map((id) => personnel.find((p) => p.id === id))
    .filter((p): p is Personnel => !!p && p.id !== team?.leaderId);

  return (
    <div className="border-4 border-foreground/10 rounded-lg overflow-hidden bg-card">
      <div className="bg-muted/40 p-4 border-b-4 border-foreground/10">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 mb-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Ekip</Label>
            <Select value={entry.teamId} onValueChange={(v) => onChange({ ...entry, teamId: v })}>
              <SelectTrigger><SelectValue placeholder="Ekip seçin" /></SelectTrigger>
              <SelectContent>
                {teams.map((t) => <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Araç</Label>
            <Select value={entry.vehicleId ?? "none"} onValueChange={(v) => onChange({ ...entry, vehicleId: v === "none" ? null : v })}>
              <SelectTrigger><SelectValue placeholder="Araç seçin" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Atanmadı</SelectItem>
                {vehicles.map((v) => <SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
        </div>

        {team && (
          <div className="text-center">
            <p className="text-sm font-semibold text-foreground">{leader ? `${leader.firstName} ${leader.lastName}` : "Ekip lideri atanmadı"}</p>
            <p className="text-xs text-muted-foreground">{team.phone ?? leader?.phone ?? "-"}</p>
          </div>
        )}
      </div>

      {team && (
        <div className="p-4 border-b">
          <p className="text-xs font-medium text-muted-foreground mb-2">Personel</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {members.length === 0 && <p className="text-xs text-muted-foreground col-span-2">Bu ekipte üye yok.</p>}
            {members.map((m) => (
              <div key={m.id} className="flex items-center gap-2">
                <Avatar className="h-6 w-6"><AvatarFallback className="text-[10px] bg-primary/10 text-primary">{initials(m.firstName, m.lastName)}</AvatarFallback></Avatar>
                <span className="text-sm text-foreground">{m.firstName} {m.lastName}</span>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="p-4 space-y-3">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <Label className="text-xs">Proje</Label>
            <Select value={entry.projectId ?? "none"} onValueChange={(v) => onChange({ ...entry, projectId: v === "none" ? null : v })}>
              <SelectTrigger><SelectValue placeholder="Proje seçin" /></SelectTrigger>
              <SelectContent>
                <SelectItem value="none">Serbest metin</SelectItem>
                {projects.map((p) => <SelectItem key={p.id} value={p.id}>{p.projectCode} — {p.projectName}</SelectItem>)}
              </SelectContent>
            </Select>
          </div>
          <div className="space-y-1.5">
            <Label className="text-xs">Mevki</Label>
            <Input value={entry.location} onChange={(e) => onChange({ ...entry, location: e.target.value })} placeholder="İlçe / mahalle" />
          </div>
        </div>

        {!entry.projectId && (
          <div className="space-y-1.5">
            <Label className="text-xs">Proje (serbest metin)</Label>
            <Input
              value={entry.projectFreeText ?? ""}
              onChange={(e) => onChange({ ...entry, projectFreeText: e.target.value })}
              placeholder="Listede yoksa proje adını yazın"
            />
          </div>
        )}

        <div className="space-y-1.5">
          <Label className="text-xs">Yapılacak İş</Label>
          <Textarea rows={2} value={entry.taskDescription} onChange={(e) => onChange({ ...entry, taskDescription: e.target.value })} />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs">Notlar</Label>
          <Textarea rows={1} value={entry.notes ?? ""} onChange={(e) => onChange({ ...entry, notes: e.target.value })} />
        </div>

        <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={onRemove}>
          <Trash2 className="h-3.5 w-3.5" /> Bu Ekibi Kaldır
        </Button>
      </div>
    </div>
  );
}
