"use client";

import { useForm, Controller } from "react-hook-form";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Checkbox } from "@/components/ui/checkbox";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { DialogFooter } from "@/components/ui/dialog";
import { Team, TEAM_TYPE_LABELS, Personnel, Vehicle } from "@/types/domain";
import { personnelService } from "@/services/personnel.service";
import { vehiclesService } from "@/services/vehicles.service";

export interface TeamFormValues {
  name: string;
  leaderId: string | null;
  phone: string | null;
  teamType: Team["teamType"];
  vehicleId: string | null;
  isActive: boolean;
  memberIds: string[];
}

export const emptyTeamValues: TeamFormValues = {
  name: "",
  leaderId: null,
  phone: null,
  teamType: "genel",
  vehicleId: null,
  isActive: true,
  memberIds: [],
};

export function TeamForm({
  defaultValues,
  onSubmit,
  onCancel,
}: {
  defaultValues?: TeamFormValues;
  onSubmit: (values: TeamFormValues) => Promise<void>;
  onCancel: () => void;
}) {
  const [personnel, setPersonnel] = useState<Personnel[]>([]);
  const [vehicles, setVehicles] = useState<Vehicle[]>([]);
  const { register, handleSubmit, control, watch, formState: { isSubmitting } } = useForm<TeamFormValues>({
    defaultValues: defaultValues ?? emptyTeamValues,
  });

  const selectedMembers = watch("memberIds") ?? [];

  useEffect(() => {
    personnelService.list().then((list) => setPersonnel(list.filter((p) => p.isActive)));
    vehiclesService.list().then((list) => setVehicles(list.filter((v) => v.isActive)));
  }, []);

  return (
    <form onSubmit={handleSubmit(async (v) => onSubmit(v))} className="space-y-4">
      <div className="space-y-1.5">
        <Label>Ekip Adı</Label>
        <Input {...register("name", { required: true })} placeholder="Fiber 1" />
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Ekip Türü</Label>
          <Controller
            control={control}
            name="teamType"
            render={({ field }) => (
              <Select value={field.value} onValueChange={field.onChange}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  {Object.entries(TEAM_TYPE_LABELS).map(([k, v]) => (
                    <SelectItem key={k} value={k}>{v}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Telefon</Label>
          <Input {...register("phone")} placeholder="05xx xxx xx xx" />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div className="space-y-1.5">
          <Label>Ekip Lideri</Label>
          <Controller
            control={control}
            name="leaderId"
            render={({ field }) => (
              <Select value={field.value ?? "none"} onValueChange={(v) => field.onChange(v === "none" ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Seçilmedi</SelectItem>
                  {personnel.map((p) => (
                    <SelectItem key={p.id} value={p.id}>{p.firstName} {p.lastName}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
        <div className="space-y-1.5">
          <Label>Araç</Label>
          <Controller
            control={control}
            name="vehicleId"
            render={({ field }) => (
              <Select value={field.value ?? "none"} onValueChange={(v) => field.onChange(v === "none" ? null : v)}>
                <SelectTrigger><SelectValue /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Atanmadı</SelectItem>
                  {vehicles.map((v) => (
                    <SelectItem key={v.id} value={v.id}>{v.plate}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            )}
          />
        </div>
      </div>

      <div className="space-y-1.5">
        <Label>Ekip Üyeleri</Label>
        <div className="border rounded-md p-2 max-h-40 overflow-y-auto space-y-1">
          {personnel.map((p) => (
            <Controller
              key={p.id}
              control={control}
              name="memberIds"
              render={({ field }) => (
                <label className="flex items-center gap-2 text-sm py-1 cursor-pointer">
                  <Checkbox
                    checked={field.value?.includes(p.id)}
                    onCheckedChange={(checked) => {
                      const current = field.value ?? [];
                      field.onChange(checked ? [...current, p.id] : current.filter((id) => id !== p.id));
                    }}
                  />
                  {p.firstName} {p.lastName} <span className="text-muted-foreground">({p.position})</span>
                </label>
              )}
            />
          ))}
        </div>
        <p className="text-xs text-muted-foreground">{selectedMembers.length} personel seçildi</p>
      </div>

      <Controller
        control={control}
        name="isActive"
        render={({ field }) => (
          <label className="flex items-center gap-2 text-sm cursor-pointer">
            <Checkbox checked={field.value} onCheckedChange={field.onChange} /> Aktif
          </label>
        )}
      />

      <DialogFooter>
        <Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button>
        <Button type="submit" disabled={isSubmitting}>{isSubmitting ? "Kaydediliyor..." : "Kaydet"}</Button>
      </DialogFooter>
    </form>
  );
}
