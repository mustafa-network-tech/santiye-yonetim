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
import {
  PROJECT_CATEGORY_LABELS, PROJECT_STATUS_LABELS, PROJECT_PRIORITY_LABELS, Team,
} from "@/types/domain";
import { projectSchema, ProjectFormValues, emptyProjectValues } from "../schemas/project.schema";
import { teamsService } from "@/services/teams.service";

export function ProjectForm({
  defaultValues,
  onSubmit,
  onCancel,
}: {
  defaultValues?: ProjectFormValues;
  onSubmit: (values: ProjectFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [teams, setTeams] = useState<Team[]>([]);
  const {
    register,
    handleSubmit,
    control,
    formState: { errors, isSubmitting },
  } = useForm<ProjectFormValues>({
    resolver: zodResolver(projectSchema),
    defaultValues: defaultValues ?? emptyProjectValues,
  });

  useEffect(() => {
    teamsService.list().then(setTeams);
  }, []);

  return (
    <form
      onSubmit={handleSubmit(async (values) => {
        await onSubmit(values);
      })}
      className="space-y-4"
    >
      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Proje ID</Label>
          <Input {...register("projectCode")} placeholder="BF-2026-001" />
          {errors.projectCode && <p className="text-xs text-destructive">{errors.projectCode.message}</p>}
        </div>
        <div className="space-y-1.5">
          <Label>Proje Tipi</Label>
          <Input {...register("projectType")} placeholder="Yeraltı Fiber" />
          {errors.projectType && <p className="text-xs text-destructive">{errors.projectType.message}</p>}
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Proje Adı</Label>
        <Input {...register("projectName")} />
        {errors.projectName && <p className="text-xs text-destructive">{errors.projectName.message}</p>}
      </div>

      <div className="space-y-1.5">
        <Label>Mevki / Konum</Label>
        <Input {...register("location")} placeholder="İlçe / Mahalle" />
        {errors.location && <p className="text-xs text-destructive">{errors.location.message}</p>}
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label>Kategori</Label>
          <Controller
            control={control}
            name="category"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PROJECT_CATEGORY_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Durum</Label>
          <Controller
            control={control}
            name="status"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PROJECT_STATUS_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Öncelik</Label>
          <Controller
            control={control}
            name="priority"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(PROJECT_PRIORITY_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Atanan Ekip</Label>
          <Controller
            control={control}
            name="teamId"
            render={({ field }) => (
              <Select
                value={field.value ?? "none"}
                onValueChange={(v) => field.onChange(v === "none" ? null : v)}
              >
                <SelectTrigger><SelectValue placeholder="Ekip seçin" /></SelectTrigger>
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
          <Label>Ekip Lideri</Label>
          <Input {...register("teamLeader")} placeholder="Otomatik doldurulabilir" />
        </div>
      </div>

      <div className="grid grid-cols-3 gap-3">
        <div className="space-y-1.5">
          <Label>Başlangıç Tarihi</Label>
          <Input type="date" {...register("startDate")} />
        </div>
        <div className="space-y-1.5">
          <Label>Hedef Tarih</Label>
          <Input type="date" {...register("targetDate")} />
        </div>
        <div className="space-y-1.5">
          <Label>Tamamlanma Tarihi</Label>
          <Input type="date" {...register("completedDate")} />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Notlar</Label>
        <Textarea rows={2} {...register("notes")} />
      </div>

      <div className="border rounded-md p-3 space-y-2">
        <p className="text-sm font-medium text-foreground mb-1">Teknik Durum</p>
        <div className="grid grid-cols-2 sm:grid-cols-3 gap-2">
          <CheckField control={control} name="hasEk" label="EK Var" />
          <CheckField control={control} name="hasObk" label="OBK Var" />
          <CheckField control={control} name="obkPulled" label="OBK Çekildi" />
          <CheckField control={control} name="cablePulled" label="Kablo Çekildi" />
          <CheckField control={control} name="hasExcavation" label="Kazı Var" />
          <CheckField control={control} name="excavationDone" label="Kazı Yapıldı" />
        </div>
      </div>

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Kaydet"}</Button>
      </DialogFooter>
    </form>
  );
}

function CheckField({ control, name, label }: { control: any; name: keyof ProjectFormValues; label: string }) {
  return (
    <Controller
      control={control}
      name={name}
      render={({ field }) => (
        <label className="flex items-center gap-2 text-sm text-foreground cursor-pointer">
          <Checkbox checked={!!field.value} onCheckedChange={field.onChange} />
          {label}
        </label>
      )}
    />
  );
}
