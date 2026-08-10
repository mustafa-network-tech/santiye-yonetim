"use client";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from "@/components/ui/select";
import { Personnel,Vehicle,Project,DailyWorkPlanTeamEntry } from "@/types/domain";

type Entry=Omit<DailyWorkPlanTeamEntry,"id">;
export function WorkPlanEntryCard({entry,personnel,vehicles,projects,unavailablePersonnelIds,unavailableVehicleIds,onChange,onRemove}:{entry:Entry;personnel:Personnel[];vehicles:Vehicle[];projects:Project[];unavailablePersonnelIds:Set<string>;unavailableVehicleIds:Set<string>;onChange:(entry:Entry)=>void;onRemove:()=>void}){
 const active=personnel.filter(p=>p.isActive&&!unavailablePersonnelIds.has(p.id)),availableVehicles=vehicles.filter(v=>!unavailableVehicleIds.has(v.id)),leader=active.find(p=>p.id===entry.leaderPersonnelId);
 function toggleMember(id:string,checked:boolean){const ids=checked?[...entry.memberPersonnelIds,id]:entry.memberPersonnelIds.filter(x=>x!==id);onChange({...entry,memberPersonnelIds:ids});}
 return <div className="border-4 border-foreground/10 rounded-lg overflow-hidden bg-card">
  <div className="bg-muted/40 p-4 border-b-4 border-foreground/10 space-y-3">
   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div className="space-y-1.5"><Label className="text-xs">Ekip Türü / Adı</Label><Input value={entry.teamType} onChange={e=>onChange({...entry,teamType:e.target.value})} placeholder="Kazı Ekibi"/></div><div className="space-y-1.5"><Label className="text-xs">Ekip Başı</Label><Select value={entry.leaderPersonnelId??""} onValueChange={v=>onChange({...entry,leaderPersonnelId:v,memberPersonnelIds:entry.memberPersonnelIds.filter(id=>id!==v)})}><SelectTrigger><SelectValue placeholder="Ekip başı seçin"/></SelectTrigger><SelectContent>{active.map(p=><SelectItem key={p.id} value={p.id}><PersonLabel person={p}/></SelectItem>)}</SelectContent></Select></div></div>
   {leader&&<div className="rounded-md border bg-card p-3"><p className="text-sm font-semibold">{leader.firstName} {leader.lastName}</p>{leader.position&&<p className="text-xs text-muted-foreground">({leader.position})</p>}<p className="text-xs text-muted-foreground mt-1">{leader.phone||"Telefon kayıtlı değil"}</p></div>}
  </div>
  <div className="p-4 border-b"><p className="text-xs font-medium text-muted-foreground mb-2">Ekip Personeli</p><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{active.filter(p=>p.id!==entry.leaderPersonnelId).map(p=><label key={p.id} className="flex items-center gap-2 text-sm"><Checkbox checked={entry.memberPersonnelIds.includes(p.id)} onCheckedChange={v=>toggleMember(p.id,v===true)}/><PersonLabel person={p}/></label>)}</div></div>
  <div className="p-4 space-y-3"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div className="space-y-1.5"><Label className="text-xs">Araç</Label><Select value={entry.vehicleId??""} onValueChange={v=>onChange({...entry,vehicleId:v})}><SelectTrigger><SelectValue placeholder="Araç seçin"/></SelectTrigger><SelectContent>{availableVehicles.map(v=><SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label className="text-xs">Proje</Label><Select value={entry.projectId??"none"} onValueChange={v=>onChange({...entry,projectId:v==="none"?null:v})}><SelectTrigger><SelectValue/></SelectTrigger><SelectContent><SelectItem value="none">Serbest metin</SelectItem>{projects.map(p=><SelectItem key={p.id} value={p.id}>{p.projectCode} — {p.projectName}</SelectItem>)}</SelectContent></Select></div></div>
   {!entry.projectId&&<div className="space-y-1.5"><Label className="text-xs">Proje (serbest metin)</Label><Input value={entry.projectFreeText??""} onChange={e=>onChange({...entry,projectFreeText:e.target.value})}/></div>}
   <div className="space-y-1.5"><Label className="text-xs">Mevki</Label><Input value={entry.location} onChange={e=>onChange({...entry,location:e.target.value})}/></div><div className="space-y-1.5"><Label className="text-xs">Yapılacak İş</Label><Textarea rows={2} value={entry.taskDescription} onChange={e=>onChange({...entry,taskDescription:e.target.value})}/></div><div className="space-y-1.5"><Label className="text-xs">Notlar</Label><Textarea rows={1} value={entry.notes??""} onChange={e=>onChange({...entry,notes:e.target.value})}/></div>
   <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={onRemove}><Trash2 className="h-3.5 w-3.5"/> Bu Ekibi Kaldır</Button>
  </div>
 </div>;
}

function PersonLabel({person}:{person:Personnel}){return <span className="flex flex-col leading-tight"><span>{person.firstName} {person.lastName}</span>{person.position&&<span className="text-xs text-muted-foreground">({person.position})</span>}</span>;}
