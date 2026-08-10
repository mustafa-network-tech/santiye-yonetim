"use client";

import { useEffect, useMemo, useState } from "react";
import { CalendarDays, Pencil, Plus, Search, Users, WalletCards } from "lucide-react";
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
import { personnelService, PersonnelAttendanceSummary } from "@/services/personnel.service";
import { payrollService, PayrollRow, PersonnelAdvance } from "@/services/payroll.service";
import { Personnel } from "@/types/domain";
import { daysSince, formatDate } from "@/lib/utils";

export function PersonnelListTab() {
  const [personnel,setPersonnel]=useState<Personnel[]>([]);
  const [summaries,setSummaries]=useState<PersonnelAttendanceSummary[]>([]);
  const [loading,setLoading]=useState(true);
  const [search,setSearch]=useState("");
  const [statusFilter,setStatusFilter]=useState("active");
  const [createOpen,setCreateOpen]=useState(false);
  const [selected,setSelected]=useState<Personnel|null>(null);
  const [editing,setEditing]=useState<Personnel|null>(null);
  const [advances,setAdvances]=useState<PersonnelAdvance[]>([]);
  const [payroll,setPayroll]=useState<PayrollRow|null>(null);
  const [detailLoading,setDetailLoading]=useState(false);

  async function load(){setLoading(true);try{const now=new Date();const [people,attendance]=await Promise.all([personnelService.list(),personnelService.attendanceSummaries(now.getFullYear(),now.getMonth()+1)]);setPersonnel(people);setSummaries(attendance);}finally{setLoading(false);}}
  useEffect(()=>{load();},[]);

  const filtered=useMemo(()=>personnel.filter(person=>{
    if(statusFilter==="active"&&!person.isActive)return false;if(statusFilter==="inactive"&&person.isActive)return false;
    const term=search.toLocaleLowerCase("tr-TR");return !term||`${person.firstName} ${person.lastName} ${person.tcIdentityNumber??""} ${person.position} ${person.phone}`.toLocaleLowerCase("tr-TR").includes(term);
  }),[personnel,search,statusFilter]);

  async function handleCreate(values:any){try{await personnelService.create(values);toast.success("Personel eklendi.");setCreateOpen(false);await load();}catch{toast.error("Personel eklenemedi.");}}
  async function handleUpdate(values:any){if(!editing)return;try{await personnelService.update(editing.id,values);toast.success("Personel güncellendi.");setEditing(null);setSelected(null);await load();}catch{toast.error("Güncelleme başarısız.");}}
  async function handleDeactivate(id:string){try{await personnelService.deactivate(id);toast.success("Personel pasife alındı.");setSelected(null);await load();}catch{toast.error("İşlem başarısız.");}}
  async function openDetail(person:Personnel){setSelected(person);setDetailLoading(true);setAdvances([]);setPayroll(null);try{const now=new Date();const monthNumber=now.getMonth()+1;const month=`${now.getFullYear()}-${String(monthNumber).padStart(2,"0")}`;const [advanceRows,payrollRows]=await Promise.all([payrollService.listAdvances(month),payrollService.getMonthly(now.getFullYear(),monthNumber)]);setAdvances(advanceRows.filter(row=>row.personnelId===person.id));setPayroll(payrollRows.find(row=>row.personnel_id===person.id)??null);}catch{toast.error("Maaş ve avans bilgileri yüklenemedi.");}finally{setDetailLoading(false);}}

  return <div>
    <div className="flex flex-col sm:flex-row gap-2 mb-4 justify-between"><div className="flex flex-col sm:flex-row gap-2 flex-1"><div className="relative flex-1 max-w-sm"><Search className="absolute left-2.5 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground"/><Input className="pl-8" placeholder="Ad, TC, görev veya telefon ara..." value={search} onChange={event=>setSearch(event.target.value)}/></div><Select value={statusFilter} onValueChange={setStatusFilter}><SelectTrigger className="w-full sm:w-40"><SelectValue/></SelectTrigger><SelectContent><SelectItem value="active">Aktif</SelectItem><SelectItem value="inactive">Pasif</SelectItem><SelectItem value="all">Tümü</SelectItem></SelectContent></Select></div><PermissionGate permission="personnel.create"><Button onClick={()=>setCreateOpen(true)}><Plus className="h-4 w-4"/> Personel Ekle</Button></PermissionGate></div>
    {loading?<div className="space-y-2">{Array.from({length:5}).map((_,index)=><Skeleton key={index} className="h-11"/>)}</div>:filtered.length===0?<EmptyState icon={Users} title="Personel bulunamadı" description="Arama kriterlerinizi değiştirin veya yeni personel ekleyin."/>:<div className="border rounded-lg overflow-hidden"><Table><TableHeader><TableRow><TableHead>Ad Soyad</TableHead><TableHead>TC Kimlik No</TableHead><TableHead>Görev</TableHead><TableHead>Telefon</TableHead></TableRow></TableHeader><TableBody>{filtered.map(person=><TableRow key={person.id} className="cursor-pointer hover:bg-muted/60" onClick={()=>openDetail(person)}><TableCell className="font-medium">{person.firstName} {person.lastName}</TableCell><TableCell className="text-muted-foreground">{person.tcIdentityNumber??"-"}</TableCell><TableCell className="text-muted-foreground">{person.position||"-"}</TableCell><TableCell className="text-muted-foreground">{person.phone||"-"}</TableCell></TableRow>)}</TableBody></Table></div>}

    <Dialog open={createOpen} onOpenChange={setCreateOpen}><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>Yeni Personel Ekle</DialogTitle></DialogHeader><PersonnelForm defaultValues={emptyPersonnelValues} onSubmit={handleCreate} onCancel={()=>setCreateOpen(false)}/></DialogContent></Dialog>
    <Dialog open={!!selected} onOpenChange={open=>!open&&setSelected(null)}><DialogContent className="max-w-2xl max-h-[90vh] overflow-y-auto">{selected&&<PersonnelDetail person={selected} summary={summaries.find(item=>item.personnel_id===selected.id)} advances={advances} payroll={payroll} loading={detailLoading} onEdit={()=>setEditing(selected)} onDeactivate={()=>handleDeactivate(selected.id)}/>}</DialogContent></Dialog>
    <Dialog open={!!editing} onOpenChange={open=>!open&&setEditing(null)}><DialogContent className="max-w-xl"><DialogHeader><DialogTitle>Personeli Düzenle</DialogTitle></DialogHeader>{editing&&<PersonnelForm defaultValues={{...editing,tcIdentityNumber:editing.tcIdentityNumber??""}} onSubmit={handleUpdate} onCancel={()=>setEditing(null)}/>}</DialogContent></Dialog>
  </div>;
}

function PersonnelDetail({person,summary,advances,payroll,loading,onEdit,onDeactivate}:{person:Personnel;summary?:PersonnelAttendanceSummary;advances:PersonnelAdvance[];payroll:PayrollRow|null;loading:boolean;onEdit:()=>void;onDeactivate:()=>void}){
  const advanceTotal=advances.reduce((sum,item)=>sum+item.amount,0);
  return <><DialogHeader><DialogTitle className="flex items-center gap-2">{person.firstName} {person.lastName}<Badge variant={person.isActive?"success":"secondary"}>{person.isActive?"Aktif":"Pasif"}</Badge></DialogTitle></DialogHeader>
    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm"><Info label="TC Kimlik No" value={person.tcIdentityNumber||"-"}/><Info label="Telefon" value={person.phone||"-"}/><Info label="Görevi" value={person.position||"-"}/><Info label="İşe Giriş Tarihi" value={`${formatDate(person.hireDate)} · ${daysSince(person.hireDate)} gündür çalışıyor`}/></div>
    <section className="rounded-lg border p-4"><h3 className="font-semibold flex items-center gap-2 mb-3"><CalendarDays className="h-4 w-4"/> Puantaj Bilgileri</h3><div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm"><div><p className="text-muted-foreground mb-1">Bu Ay</p><p>{summary?.month_worked??0} çalıştı · {summary?.month_absent??0} eksik · {summary?.month_medical_report??0} rapor</p></div><div><p className="text-muted-foreground mb-1">Yıllık Genel</p><p>{summary?.year_worked??0} çalıştı · {summary?.year_leave??0} izin · {summary?.year_medical_report??0} rapor</p></div></div></section>
    <section className="rounded-lg border p-4"><h3 className="font-semibold flex items-center gap-2 mb-3"><WalletCards className="h-4 w-4"/> Maaş, Avans ve Alacak</h3>{loading?<Skeleton className="h-24"/>:<><div className="grid grid-cols-2 sm:grid-cols-4 gap-4 mb-4"><div><p className="text-xs text-muted-foreground">Aylık Maaş</p><p className="text-lg font-semibold">₺{person.monthlySalary.toLocaleString("tr-TR")}</p></div><div><p className="text-xs text-muted-foreground">Hak Edilen Gün</p><p className="text-lg font-semibold">{payroll?.payable_days??0} gün</p></div><div><p className="text-xs text-muted-foreground">Bu Ay Avans</p><p className="text-lg font-semibold text-destructive">−₺{advanceTotal.toLocaleString("tr-TR")}</p></div><div className="col-span-2 sm:col-span-1 rounded-md bg-emerald-50 p-2 dark:bg-emerald-950/30"><p className="text-xs text-emerald-700 dark:text-emerald-300">Net Alacak</p><p className="text-xl font-bold text-emerald-700 dark:text-emerald-300">₺{Number(payroll?.net_receivable??0).toLocaleString("tr-TR")}</p></div></div>{payroll&&<div className="grid grid-cols-2 sm:grid-cols-4 gap-2 mb-4 text-sm"><Info label="Çalıştı" value={`${payroll.worked_days} gün`}/><Info label="Otomatik HT" value={`${payroll.weekly_rest_days} gün`}/><Info label="Brüt Hakediş" value={`₺${Number(payroll.gross_accrued).toLocaleString("tr-TR")}`}/><Info label="Pazar Mesaisi" value={`${payroll.overtime_days} gün · ₺${Number(payroll.overtime_payment).toLocaleString("tr-TR")}`}/></div>}{advances.length?<div className="space-y-2">{advances.map(item=><div key={item.id} className="flex justify-between rounded-md bg-muted/50 px-3 py-2 text-sm"><span>{formatDate(item.advanceDate)}{item.notes?` · ${item.notes}`:""}</span><strong>₺{item.amount.toLocaleString("tr-TR")}</strong></div>)}</div>:<p className="text-sm text-muted-foreground">Bu ay avans kaydı yok.</p>}</>}</section>
    {person.note&&<section className="rounded-lg border p-4"><p className="text-sm text-muted-foreground">Not</p><p className="mt-1">{person.note}</p></section>}
    <div className="flex flex-wrap justify-end gap-2"><PermissionGate permission="personnel.update"><Button variant="outline" onClick={onEdit}><Pencil className="h-4 w-4"/> Düzenle</Button></PermissionGate>{person.isActive&&<PermissionGate permission="personnel.deactivate"><Button variant="destructive" onClick={onDeactivate}>Pasife Al</Button></PermissionGate>}</div>
  </>;
}

function Info({label,value}:{label:string;value:string}){return <div className="rounded-lg border p-3"><span className="text-muted-foreground">{label}</span><p className="font-medium mt-1">{value}</p></div>;}
