"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { useSearchParams } from "next/navigation";
import { Save, ChevronLeft, ChevronRight, Plus, CalendarRange, StickyNote, Trash2 } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Dialog,DialogContent,DialogHeader,DialogTitle,DialogFooter } from "@/components/ui/dialog";
import { Select,SelectContent,SelectItem,SelectTrigger,SelectValue } from "@/components/ui/select";
import { Table,TableBody,TableCell,TableHead,TableHeader,TableRow } from "@/components/ui/table";
import { Skeleton } from "@/components/ui/skeleton";
import { PageHeader } from "@/components/shared/page-header";
import { PermissionGate } from "@/components/shared/permission-gate";
import { ConfirmDialog } from "@/components/shared/confirm-dialog";
import { AttendanceGrid, AttendanceCellChange } from "@/modules/attendance/components/attendance-grid";
import { attendanceService } from "@/services/attendance.service";
import { personnelService } from "@/services/personnel.service";
import { payrollService, PayrollRow, PersonnelAdvance } from "@/services/payroll.service";
import { Personnel, AttendanceRecord, AttendanceStatus, ATTENDANCE_STATUS_LABELS, ATTENDANCE_STATUS_SYMBOLS } from "@/types/domain";
import { AttendancePeriod } from "@/types/phase5";
import { useAuth } from "@/hooks/use-auth";
import { formatDate } from "@/lib/utils";

const MONTH_NAMES = [
  "Ocak", "Şubat", "Mart", "Nisan", "Mayıs", "Haziran",
  "Temmuz", "Ağustos", "Eylül", "Ekim", "Kasım", "Aralık",
];

function daysInMonth(year: number, month: number) {
  return new Date(year, month, 0).getDate();
}

function money(value: number | string | null | undefined) {
  return `₺${Number(value ?? 0).toLocaleString("tr-TR")}`;
}

function PuantajView({ historyMode = false }: { historyMode?: boolean }) {
  const { profile, can } = useAuth();
  const canWrite = can("attendance.update");
  const now = new Date();
  const [year, setYear] = useState(now.getFullYear());
  const [month, setMonth] = useState(now.getMonth() + 1); // 1-12
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [records, setRecords] = useState<AttendanceRecord[]>([]);
  const [pendingChanges, setPendingChanges] = useState<Map<string, AttendanceStatus>>(new Map());
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [payroll,setPayroll]=useState<PayrollRow[]>([]);
  const [advances,setAdvances]=useState<PersonnelAdvance[]>([]);
  const [periods,setPeriods]=useState<AttendancePeriod[]>([]);
  const [monthNote,setMonthNote]=useState("");
  const [savedMonthNote,setSavedMonthNote]=useState("");
  const [noteSaving,setNoteSaving]=useState(false);
  const [fillingSundays,setFillingSundays]=useState(false);
  const [advanceOpen,setAdvanceOpen]=useState(false);
  const [advancePersonnelId,setAdvancePersonnelId]=useState("");
  const [advanceDate,setAdvanceDate]=useState(() => new Date().toISOString().slice(0, 10));
  const [advanceAmount,setAdvanceAmount]=useState("");
  const [advanceNote,setAdvanceNote]=useState("");

  const yearMonth = `${year}-${String(month).padStart(2, "0")}`;
  const totalDays = daysInMonth(year, month);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const [p, r, payrollRows, advanceRows, note, periodRows] = await Promise.all([
        personnelService.list(),
        attendanceService.listByMonth(yearMonth),
        payrollService.getMonthly(year, month),
        payrollService.listAdvances(yearMonth),
        attendanceService.getMonthNote(year, month),
        attendanceService.listPeriods(),
      ]);
      setPersonnel(p.filter((x) => x.isActive));
      setRecords(r);
      setPayroll(payrollRows);
      setAdvances(advanceRows);
      setMonthNote(note?.notes ?? "");
      setSavedMonthNote(note?.notes ?? "");
      setPeriods(periodRows);
      setPendingChanges(new Map());
    } finally {
      setLoading(false);
    }
  }, [year, month, yearMonth]);

  useEffect(() => {
    load();
  }, [load]);

  function handleCellChange(change: AttendanceCellChange) {
    const key = `${change.personnelId}::${change.date}`;
    setPendingChanges((prev) => new Map(prev).set(key, change.status));
  }

  async function handleSave() {
    if (!profile || pendingChanges.size === 0) return;
    setSaving(true);
    try {
      const changes = Array.from(pendingChanges.entries()).map(([key, status]) => {
        const [personnelId, date] = key.split("::");
        return { personnelId, date, status };
      });
      await attendanceService.bulkUpsert(changes, profile.id);
      toast.success(`${changes.length} kayıt kaydedildi.`);
      load();
    } catch {
      toast.error("Kaydetme başarısız.");
    } finally {
      setSaving(false);
    }
  }

  /** Pazar günleri için otomatik hafta tatili kaydı; mevcut kayıtların üzerine yazmaz. */
  async function handleFillSundays() {
    setFillingSundays(true);
    try {
      await attendanceService.ensureSundays(year, month);
      toast.success("Pazar günleri için hafta tatili kayıtları tamamlandı.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Hafta tatili kayıtları oluşturulamadı.");
    } finally {
      setFillingSundays(false);
    }
  }

  async function handleSaveMonthNote() {
    setNoteSaving(true);
    try {
      await attendanceService.saveMonthNote(year, month, monthNote);
      setSavedMonthNote(monthNote);
      toast.success("Ay notu kaydedildi.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Ay notu kaydedilemedi.");
    } finally {
      setNoteSaving(false);
    }
  }

  async function handleAdvance(){
    if(!advancePersonnelId){toast.error("Personel seçin.");return;}
    if(!(Number(advanceAmount)>0)){toast.error("Geçerli bir tutar girin.");return;}
    try{
      await payrollService.createAdvance(advancePersonnelId,advanceDate,Number(advanceAmount),advanceNote||null);
      toast.success("Avans kaydedildi.");
      setAdvanceOpen(false);setAdvanceAmount("");setAdvanceNote("");
      load();
    }catch(e){toast.error(e instanceof Error?e.message:"Avans kaydedilemedi.");}
  }

  async function handleRemoveAdvance(id: string) {
    try {
      await payrollService.removeAdvance(id);
      toast.success("Avans kaydı silindi.");
      await load();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Avans silinemedi.");
    }
  }

  function changeMonth(delta: number) {
    let newMonth = month + delta;
    let newYear = year;
    if (newMonth > 12) { newMonth = 1; newYear += 1; }
    if (newMonth < 1) { newMonth = 12; newYear -= 1; }
    setMonth(newMonth);
    setYear(newYear);
  }

  const summary = useMemo(() => {
    const merged = new Map<string, AttendanceStatus>();
    for (const r of records) merged.set(`${r.personnelId}::${r.date}`, r.status);
    for (const [key, status] of pendingChanges) merged.set(key, status);

    const counts: Record<AttendanceStatus, number> = { worked: 0, absent: 0, leave: 0, report: 0, week_off: 0 };
    for (const status of merged.values()) counts[status]++;
    return counts;
  }, [records, pendingChanges]);

  const personnelName = useCallback(
    (id: string) => {
      const person = personnel.find((item) => item.id === id);
      return person ? `${person.firstName} ${person.lastName}` : payroll.find((row) => row.personnel_id === id)?.full_name ?? "-";
    },
    [personnel, payroll],
  );

  return (
    <div>
      <PageHeader
        title={historyMode ? "Geçmiş Puantaj" : "Puantaj"}
        description={historyMode ? "Geçmiş dönem puantaj arşivi (salt okunur)" : "Aylık personel devam takibi"}
        actions={!historyMode &&
          <><PermissionGate permission="attendance.update"><Button variant="outline" onClick={handleFillSundays} disabled={fillingSundays}><CalendarRange className="h-4 w-4"/> {fillingSundays?"Hazırlanıyor...":"Hafta Tatillerini Doldur"}</Button></PermissionGate><PermissionGate permission="attendance.update"><Button variant="outline" onClick={()=>setAdvanceOpen(true)}><Plus className="h-4 w-4"/> Avans Ekle</Button></PermissionGate><PermissionGate permission="attendance.update">
            <Button onClick={handleSave} disabled={saving || pendingChanges.size === 0}>
              <Save className="h-4 w-4" />
              {saving ? "Kaydediliyor..." : `Kaydet${pendingChanges.size > 0 ? ` (${pendingChanges.size})` : ""}`}
            </Button>
          </PermissionGate></>
        }
      />

      <div className="flex items-center gap-2 mb-4">
        <Button variant="outline" size="icon" onClick={() => changeMonth(-1)}><ChevronLeft className="h-4 w-4" /></Button>
        <span className="text-sm font-medium text-foreground w-32 text-center">{MONTH_NAMES[month - 1]} {year}</span>
        <Button variant="outline" size="icon" onClick={() => changeMonth(1)}><ChevronRight className="h-4 w-4" /></Button>
      </div>

      {historyMode && (
        <Card className="mb-4">
          <CardContent className="pt-6">
            <h2 className="font-semibold mb-3 flex items-center gap-1.5"><CalendarRange className="h-4 w-4" /> Puantaj Arşivi</h2>
            {periods.length === 0 ? (
              <p className="text-sm text-muted-foreground">Kayıtlı puantaj dönemi bulunamadı.</p>
            ) : (
              <div className="flex flex-wrap gap-2">
                {periods.map((period) => {
                  const isCurrent = period.year === year && period.month === month;
                  return (
                    <Button
                      key={`${period.year}-${period.month}`}
                      variant={isCurrent ? "default" : "outline"}
                      size="sm"
                      onClick={() => { setYear(period.year); setMonth(period.month); }}
                    >
                      {MONTH_NAMES[period.month - 1]} {period.year}
                      <Badge variant="secondary" className="ml-1.5 font-normal">{period.personnelCount} personel</Badge>
                    </Button>
                  );
                })}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex flex-wrap gap-3 mb-4">
        {(Object.keys(ATTENDANCE_STATUS_LABELS) as AttendanceStatus[]).filter(s=>s!=="week_off").map((s) => (
          <div key={s} className="flex items-center gap-1.5 text-xs text-muted-foreground">
            <span className="font-semibold">{ATTENDANCE_STATUS_SYMBOLS[s]}</span> {ATTENDANCE_STATUS_LABELS[s]}: {summary[s]}
          </div>
        ))}
      </div>

      {loading ? (
        <Skeleton className="h-96" />
      ) : (
        <AttendanceGrid
          personnel={personnel}
          daysInMonth={totalDays}
          yearMonth={yearMonth}
          records={records}
          pendingChanges={pendingChanges}
          onCellChange={handleCellChange}
          readOnly={historyMode}
        />
      )}

      <Card className="mt-6">
        <CardContent className="pt-6">
          <h2 className="font-semibold mb-3 flex items-center gap-1.5"><StickyNote className="h-4 w-4" /> {MONTH_NAMES[month - 1]} {year} Puantaj Notu</h2>
          <Textarea
            rows={3}
            value={monthNote}
            readOnly={historyMode || !canWrite}
            onChange={(event) => setMonthNote(event.target.value)}
            placeholder="Bu aya ait genel puantaj açıklaması (ör. resmî tatiller, toplu izin, ödeme notu)..."
          />
          {!historyMode && (
            <PermissionGate permission="attendance.update">
              <div className="flex justify-end mt-3">
                <Button size="sm" onClick={handleSaveMonthNote} disabled={noteSaving || monthNote === savedMonthNote}>
                  <Save className="h-4 w-4" /> {noteSaving ? "Kaydediliyor..." : "Notu Kaydet"}
                </Button>
              </div>
            </PermissionGate>
          )}
        </CardContent>
      </Card>

      <Card className="mt-6"><CardContent className="pt-6"><h2 className="font-semibold mb-3">Aylık Maaş / Hakediş Özeti</h2><div className="overflow-auto"><Table><TableHeader><TableRow><TableHead>Personel</TableHead><TableHead>Aylık Maaş</TableHead><TableHead>Çalıştı</TableHead><TableHead>HT</TableHead><TableHead>Hak Edilen Gün</TableHead><TableHead>Pazar Mesaisi</TableHead><TableHead>Devamsızlık</TableHead><TableHead>Brüt Hakediş</TableHead><TableHead>Avans</TableHead><TableHead>Alacak</TableHead></TableRow></TableHeader><TableBody>{payroll.map(r=><TableRow key={r.personnel_id}><TableCell className="font-medium">{r.full_name}</TableCell><TableCell>{money(r.monthly_salary)}</TableCell><TableCell>{r.worked_days}</TableCell><TableCell>{r.weekly_rest_days}</TableCell><TableCell>{r.payable_days}</TableCell><TableCell>{r.overtime_days}</TableCell><TableCell className="text-muted-foreground">{r.absence_days} gün · −{money(r.absence_deduction)}</TableCell><TableCell>{money(r.gross_accrued)}</TableCell><TableCell>{money(r.advance_total)}</TableCell><TableCell className="font-semibold">{money(r.net_receivable)}</TableCell></TableRow>)}</TableBody></Table></div></CardContent></Card>

      <Card className="mt-6">
        <CardContent className="pt-6">
          <h2 className="font-semibold mb-3">{MONTH_NAMES[month - 1]} {year} Avansları</h2>
          {advances.length === 0 ? (
            <p className="text-sm text-muted-foreground">Bu ay avans kaydı yok.</p>
          ) : (
            <div className="overflow-auto">
              <Table>
                <TableHeader>
                  <TableRow>
                    <TableHead>Tarih</TableHead><TableHead>Personel</TableHead><TableHead>Tutar</TableHead>
                    <TableHead>Açıklama</TableHead>{!historyMode && <TableHead className="w-16"></TableHead>}
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {advances.map((advance) => (
                    <TableRow key={advance.id}>
                      <TableCell className="text-muted-foreground">{formatDate(advance.advanceDate)}</TableCell>
                      <TableCell className="font-medium">{personnelName(advance.personnelId)}</TableCell>
                      <TableCell>{money(advance.amount)}</TableCell>
                      <TableCell className="text-muted-foreground">{advance.notes ?? "-"}</TableCell>
                      {!historyMode && (
                        <TableCell>
                          <PermissionGate permission="attendance.update">
                            <ConfirmDialog
                              title="Avans kaydını sil"
                              description={`${personnelName(advance.personnelId)} için ${formatDate(advance.advanceDate)} tarihli ${money(advance.amount)} tutarındaki avans kaydı silinecek. Bu işlem geri alınamaz.`}
                              confirmLabel="Avansı Sil"
                              onConfirm={() => handleRemoveAdvance(advance.id)}
                              trigger={<Button size="sm" variant="ghost" className="text-destructive"><Trash2 className="h-3.5 w-3.5" /></Button>}
                            />
                          </PermissionGate>
                        </TableCell>
                      )}
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            </div>
          )}
        </CardContent>
      </Card>

      <Dialog open={advanceOpen} onOpenChange={setAdvanceOpen}><DialogContent><DialogHeader><DialogTitle>Avans Ekle</DialogTitle></DialogHeader><div className="space-y-4"><div className="space-y-1.5"><Label>Personel</Label><Select value={advancePersonnelId} onValueChange={setAdvancePersonnelId}><SelectTrigger><SelectValue placeholder="Personel seçin"/></SelectTrigger><SelectContent>{personnel.map(p=><SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName}</SelectItem>)}</SelectContent></Select></div><div className="grid grid-cols-2 gap-3"><div className="space-y-1.5"><Label>Tarih</Label><Input type="date" value={advanceDate} onChange={e=>setAdvanceDate(e.target.value)}/></div><div className="space-y-1.5"><Label>Tutar (₺)</Label><Input type="number" min="0" step="0.01" value={advanceAmount} onChange={e=>setAdvanceAmount(e.target.value)}/></div></div><div className="space-y-1.5"><Label>Açıklama</Label><Input value={advanceNote} onChange={e=>setAdvanceNote(e.target.value)}/></div></div><DialogFooter><Button variant="outline" onClick={()=>setAdvanceOpen(false)}>Vazgeç</Button><Button onClick={handleAdvance}>Kaydet</Button></DialogFooter></DialogContent></Dialog>
    </div>
  );
}

export default function PuantajPage() {
  const searchParams = useSearchParams();
  return <PuantajView historyMode={searchParams.get("mode") === "history"} />;
}
