"use client";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from "@/components/ui/select";
import { Personnel,Vehicle,DailyWorkPlanTeamEntry } from "@/types/domain";

type Entry=Omit<DailyWorkPlanTeamEntry,"id">;
export function WorkPlanEntryCard({entry,index,personnel,vehicles,teamTypeSuggestions=[],unavailablePersonnelIds,unavailableVehicleIds,onChange,onRemove}:{entry:Entry;index?:number;personnel:Personnel[];vehicles:Vehicle[];teamTypeSuggestions?:string[];unavailablePersonnelIds:Set<string>;unavailableVehicleIds:Set<string>;onChange:(entry:Entry)=>void;onRemove:()=>void}){
 const active=personnel.filter(p=>p.isActive&&!unavailablePersonnelIds.has(p.id)),availableVehicles=vehicles.filter(v=>!unavailableVehicleIds.has(v.id)),leader=personnel.find(p=>p.id===entry.leaderPersonnelId);
 const leaderCandidates=active.filter(p=>entry.memberPersonnelIds.includes(p.id)||p.id===entry.leaderPersonnelId);
 const suggestionListId=`team-type-suggestions-${index??0}`;
 const leaderPhoneMissing=Boolean(leader)&&(leader?.phone??"").trim().length<7;
 function toggleMember(id:string,checked:boolean){const ids=checked?[...entry.memberPersonnelIds,id]:entry.memberPersonnelIds.filter(x=>x!==id);onChange({...entry,memberPersonnelIds:ids});}
 return <div className="border-4 border-foreground/10 rounded-lg overflow-hidden bg-card">
  <div className="bg-muted/40 p-4 border-b-4 border-foreground/10 space-y-3">
   <div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div className="space-y-1.5"><Label className="text-xs">Ekip Türü / Adı</Label><Input list={suggestionListId} value={entry.teamType} onChange={e=>onChange({...entry,teamType:e.target.value})} placeholder="Kazı Ekibi"/><datalist id={suggestionListId}>{teamTypeSuggestions.map(suggestion=><option key={suggestion} value={suggestion}/>)}</datalist></div><div className="space-y-1.5"><Label className="text-xs">Ekip Başı</Label><Select value={entry.leaderPersonnelId??""} onValueChange={v=>onChange({...entry,leaderPersonnelId:v,memberPersonnelIds:[...(entry.leaderPersonnelId?[entry.leaderPersonnelId]:[]),...entry.memberPersonnelIds].filter(id=>id!==v)})}><SelectTrigger><SelectValue placeholder="Önce ekip personeli seçin"/></SelectTrigger><SelectContent>{leaderCandidates.map(p=><SelectItem key={p.id} value={p.id}><PersonLabel person={p}/></SelectItem>)}</SelectContent></Select></div></div>
   {leader&&<div className="rounded-md border bg-card p-3"><p className="text-sm font-semibold">{leader.firstName} {leader.lastName}</p>{leader.position&&<p className="text-xs text-muted-foreground">({leader.position})</p>}<p className={leaderPhoneMissing?"text-xs text-destructive mt-1":"text-xs text-muted-foreground mt-1"}>{leader.phone||"Telefon kayıtlı değil — ekip başı telefonu zorunludur"}</p></div>}
  </div>
  <div className="p-4 border-b"><p className="text-xs font-medium text-muted-foreground mb-2">Ekip Personeli</p><div className="grid grid-cols-1 sm:grid-cols-2 gap-2">{active.filter(p=>p.id!==entry.leaderPersonnelId).map(p=><label key={p.id} className="flex items-center gap-2 text-sm"><Checkbox checked={entry.memberPersonnelIds.includes(p.id)} onCheckedChange={v=>toggleMember(p.id,v===true)}/><PersonLabel person={p}/></label>)}</div></div>
  <div className="p-4 space-y-3"><div className="grid grid-cols-1 sm:grid-cols-2 gap-3"><div className="space-y-1.5"><Label className="text-xs">Araç</Label><Select value={entry.vehicleId??""} onValueChange={v=>onChange({...entry,vehicleId:v})}><SelectTrigger><SelectValue placeholder="Araç seçin"/></SelectTrigger><SelectContent>{availableVehicles.map(v=><SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>)}</SelectContent></Select></div><div className="space-y-1.5"><Label className="text-xs">Proje Adı</Label><Input value={entry.projectName} onChange={e=>onChange({...entry,projectName:e.target.value})} placeholder="Çanakkale Merkez FTTH"/></div></div>
   <div className="space-y-1.5"><Label className="text-xs">Proje ID (isteğe bağlı)</Label><Input value={entry.projectCode} onChange={e=>onChange({...entry,projectCode:e.target.value})} placeholder="Boş bırakılabilir"/></div>
   <Button type="button" variant="ghost" size="sm" className="text-destructive" onClick={onRemove}><Trash2 className="h-3.5 w-3.5"/> Bu Ekibi Kaldır</Button>
  </div>
 </div>;
}

function PersonLabel({person}:{person:Personnel}){return <span className="flex flex-col leading-tight"><span>{person.firstName} {person.lastName}</span>{person.position&&<span className="text-xs text-muted-foreground">({person.position})</span>}</span>;}
