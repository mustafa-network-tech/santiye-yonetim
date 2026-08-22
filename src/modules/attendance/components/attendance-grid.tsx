"use client";

import { useMemo, useState } from "react";
import { Popover, PopoverTrigger, PopoverContent } from "@/components/ui/popover";
import { Personnel, AttendanceRecord, AttendanceStatus, ATTENDANCE_STATUS_SYMBOLS, ATTENDANCE_STATUS_LABELS } from "@/types/domain";
import { cn } from "@/lib/utils";

const STATUS_COLOR: Record<AttendanceStatus, string> = {
  worked: "text-success bg-success/10",
  absent: "text-destructive bg-destructive/10",
  leave: "text-primary bg-primary/10",
  report: "text-primary/70 bg-primary/5",
  week_off: "text-muted-foreground bg-muted",
};

export interface AttendanceCellChange {
  personnelId: string;
  date: string;
  status: AttendanceStatus;
}

export function AttendanceGrid({
  personnel,
  daysInMonth,
  yearMonth,
  records,
  pendingChanges,
  onCellChange,
  readOnly = false,
}: {
  personnel: Personnel[];
  daysInMonth: number;
  yearMonth: string; // YYYY-MM
  records: AttendanceRecord[];
  pendingChanges: Map<string, AttendanceStatus>;
  onCellChange: (change: AttendanceCellChange) => void;
  readOnly?: boolean;
}) {
  const dayList = useMemo(() => Array.from({ length: daysInMonth }, (_, i) => i + 1), [daysInMonth]);
  const istanbulNow=useMemo(()=>{const parts=new Intl.DateTimeFormat("en-CA",{timeZone:"Europe/Istanbul",year:"numeric",month:"2-digit",day:"2-digit",hour:"2-digit",hour12:false}).formatToParts(new Date());const get=(type:string)=>parts.find(part=>part.type===type)?.value??"";return{date:`${get("year")}-${get("month")}-${get("day")}`,hour:Number(get("hour"))};},[]);

  function keyFor(personnelId: string, day: number) {
    return `${personnelId}::${yearMonth}-${String(day).padStart(2, "0")}`;
  }

  function getStatus(personnelId: string, day: number): AttendanceStatus | null {
    const key = keyFor(personnelId, day);
    if (pendingChanges.has(key)) return pendingChanges.get(key)!;
    const dateStr = `${yearMonth}-${String(day).padStart(2, "0")}`;
    const record = records.find((r) => r.personnelId === personnelId && r.date === dateStr);
    return record?.status ?? null;
  }

  function isDirty(personnelId: string, day: number) {
    return pendingChanges.has(keyFor(personnelId, day));
  }

  return (
    <div className="border rounded-lg overflow-auto">
      <table className="border-collapse text-xs w-full">
        <thead>
          <tr className="bg-muted/40">
            <th className="sticky-col bg-muted/40 border-b border-r px-3 py-2 text-left font-medium text-muted-foreground min-w-[160px]">
              Personel
            </th>
            {dayList.map((day) => {
              const dateStr = `${yearMonth}-${String(day).padStart(2, "0")}`;
              const dayOfWeek = new Date(dateStr).getDay();
              return (
                <th
                  key={day}
                  className={cn(
                    "border-b border-r px-1.5 py-2 text-center font-medium min-w-[32px]",
                    dayOfWeek === 0 ? "text-muted-foreground bg-muted/60" : "text-muted-foreground"
                  )}
                >
                  {day}
                </th>
              );
            })}
          </tr>
        </thead>
        <tbody>
          {personnel.map((p) => (
            <tr key={p.id}>
              <td className="sticky-col bg-card border-b border-r px-3 py-1.5 font-medium text-foreground whitespace-nowrap">
                {p.firstName} {p.lastName}
              </td>
              {dayList.map((day) => {
                const status = getStatus(p.id, day);
                const dirty = isDirty(p.id, day);
                const dateStr=`${yearMonth}-${String(day).padStart(2,"0")}`;
                const isSunday=new Date(`${dateStr}T12:00:00`).getDay()===0;
                const canEdit=!readOnly&&(dateStr<istanbulNow.date||(dateStr===istanbulNow.date&&istanbulNow.hour>=9));
                const cellButton=<button disabled={!canEdit} title={!canEdit?"Bu gün için puantaj henüz girilemez":undefined} className={cn("w-full h-8 flex items-center justify-center text-[11px] font-semibold transition-colors",status?STATUS_COLOR[status]:"text-muted-foreground/30",dirty&&"ring-2 ring-inset ring-warning",!canEdit&&"cursor-not-allowed opacity-40 bg-muted/30")}>{status?ATTENDANCE_STATUS_SYMBOLS[status]:"·"}</button>;
                return (
                  <td key={day} className="border-b border-r p-0 text-center">
                    {!canEdit?cellButton:<Popover>
                      <PopoverTrigger asChild>
                        {cellButton}
                      </PopoverTrigger>
                      <PopoverContent className="w-44 p-1.5" align="center">
                        <div className="space-y-0.5">
                          {(Object.keys(ATTENDANCE_STATUS_LABELS) as AttendanceStatus[]).filter(s=>s!=="week_off"&&(!isSunday||s==="worked")).map((s) => (
                            <button
                              key={s}
                              onClick={() =>
                                onCellChange({
                                  personnelId: p.id,
                                  date: `${yearMonth}-${String(day).padStart(2, "0")}`,
                                  status: s,
                                })
                              }
                              className="w-full flex items-center gap-2 px-2 py-1.5 rounded-sm text-sm hover:bg-accent text-left"
                            >
                              <span className={cn("w-5 h-5 rounded flex items-center justify-center text-xs font-semibold", STATUS_COLOR[s])}>
                                {ATTENDANCE_STATUS_SYMBOLS[s]}
                              </span>
                              {ATTENDANCE_STATUS_LABELS[s]}
                            </button>
                          ))}
                        </div>
                      </PopoverContent>
                    </Popover>}
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
