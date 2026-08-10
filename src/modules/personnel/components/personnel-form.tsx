"use client";
import { useForm, Controller } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Textarea } from "@/components/ui/textarea";
import { Checkbox } from "@/components/ui/checkbox";
import { DialogFooter } from "@/components/ui/dialog";
import { personnelSchema, PersonnelFormValues, emptyPersonnelValues } from "../schemas/personnel.schema";

export function PersonnelForm({defaultValues,onSubmit,onCancel}:{defaultValues?:PersonnelFormValues;onSubmit:(values:PersonnelFormValues)=>Promise<void>;onCancel:()=>void}){
 const {register,handleSubmit,control,formState:{errors,isSubmitting}}=useForm<PersonnelFormValues>({resolver:zodResolver(personnelSchema),defaultValues:defaultValues??emptyPersonnelValues});
 return <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
  <div className="grid grid-cols-2 gap-3"><Field label="Ad" error={errors.firstName?.message}><Input {...register("firstName")}/></Field><Field label="Soyad" error={errors.lastName?.message}><Input {...register("lastName")}/></Field></div>
  <div className="grid grid-cols-2 gap-3"><Field label="TC Kimlik No" error={errors.tcIdentityNumber?.message}><Input inputMode="numeric" maxLength={11} {...register("tcIdentityNumber")}/></Field><Field label="Telefon" error={errors.phone?.message}><Input {...register("phone")} placeholder="05xx xxx xx xx"/></Field></div>
  <div className="grid grid-cols-2 gap-3"><Field label="Görev (İsteğe Bağlı)" error={errors.position?.message}><Input {...register("position")} placeholder="Boş bırakılabilir"/></Field><Field label="İşe Giriş Tarihi" error={errors.hireDate?.message}><Input type="date" {...register("hireDate")}/></Field></div>
  <Field label="Aylık Maaş (₺)" error={errors.monthlySalary?.message}><Input type="number" min="0" step="0.01" {...register("monthlySalary")}/></Field>
  <Controller control={control} name="isActive" render={({field})=><label className="flex items-center gap-2 text-sm cursor-pointer"><Checkbox checked={field.value} onCheckedChange={field.onChange}/> Aktif</label>}/>
  <Field label="Not"><Textarea rows={2} {...register("note")}/></Field>
  <DialogFooter><Button type="button" variant="outline" onClick={onCancel}>Vazgeç</Button><Button type="submit" disabled={isSubmitting}>{isSubmitting?"Kaydediliyor...":"Kaydet"}</Button></DialogFooter>
 </form>;
}
function Field({label,error,children}:{label:string;error?:string;children:React.ReactNode}){return <div className="space-y-1.5"><Label>{label}</Label>{children}{error&&<p className="text-xs text-destructive">{error}</p>}</div>;}
