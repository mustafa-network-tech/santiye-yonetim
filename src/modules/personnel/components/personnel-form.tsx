"use client";

import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "@/components/ui/dialog";
import { Team } from "@/types/domain";
import { personnelSchema, PersonnelFormValues, emptyPersonnelValues } from "../schemas/personnel.schema";
import { teamsService } from "@/services/teams.service";

export function PersonnelForm({
  defaultValues,
  onSubmit,
  onCancel,
}: {
  defaultValues?: PersonnelFormValues;
  onSubmit: (values: PersonnelFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [teams, setTeams] = useState<Team[]>([]);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<PersonnelFormValues>({
    resolver: zodResolver(personnelSchema),
    defaultValues: defaultValues ?? emptyPersonnelValues,
  });

  useEffect(() => {
    teamsService.list().then(setTeams);
  }, []);

  return (
    <form onSubmit={handleSubmit(async (v) => onSubmit(v))} className="space-y-4">
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Ad</Label>
          <Input {...register("firstName")} />
          {errors.firstName && <p className="text-xs text-destructive">{errors.firstName.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Soyad</Label>
          <Input {...register("lastName")} />
          {errors.lastName && <p className="text-xs text-destructive">{errors.lastName.message}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Telefon</Label>
          <Input {...register("phone")} placeholder="05xx xxx xx xx" />
          {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Görev</Label>
          <Input {...register("position")} placeholder="Fiber Teknisyeni" />
          {errors.position && <p className="text-xs text-destructive">{errors.position.message}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Ekip</Label>
          <Controller
            control={control}
            name="teamId"
            render={({ field }) => (
              <Select value={field.value ?? "none"} onValueChange={(v) => field.onChange(v === "none" ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Atanmadı</SelectItem>
                  {teams.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1.5">
          <Label>İşe Giriş Tarihi</Label>
          <Input type="date" {...register("hireDate")} />
          {errors.hireDate && <p className="text-xs text-destructive">{errors.hireDate.message}</p>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Yıllık İzin Hakkı (gün)</Label>
          <Input type="number" {...register("annualLeaveEntitlement")} />
        </div>
        <div className="space-y-1.5">
          <Label>Kullanılan İzin (gün)</Label>
          <Input type="number" {...register("leaveUsed")} />
        </div>
      </div>

      <div className="flex items-center gap-6">
        <Controller
          control={control}
          name="isTeamLeader"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} /> Ekip Lideri
            </label>
          )}
        />
        <Controller
          control={control}
          name="isActive"
          render={({ field }) => (
            <label className="flex items-center gap-2 text-sm cursor-pointer">
              <Checkbox checked={field.value} onCheckedChange={field.onChange} /> Aktif
            </label>
          )}
        />
      </div>

      <div className="space-y-1.5">
        <Label>Not</Label>
        <Textarea rows={2} {...register("note")} />
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Kaydet"}</Button>
      </DialogFooter>
    </form>
  );
}
