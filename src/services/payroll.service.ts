import {createSupabaseBrowserClient} from "@/lib/supabase/client";
export interface PayrollRow{personnel_id:string;full_name:string;monthly_salary:number;worked_days:number;weekly_rest_days:number;payable_days:number;absence_days:number;report_days:number;overtime_days:number;advance_total:number;absence_deduction:number;overtime_payment:number;gross_accrued:number;net_receivable:number;}
export interface PersonnelAdvance{id:string;personnelId:string;advanceDate:string;amount:number;notes:string|null;createdAt:string;}
export const payrollService={
 async getMonthly(year:number,month:number):Promise<PayrollRow[]>{const{data,error}=await createSupabaseBrowserClient().rpc("get_monthly_payroll",{p_year:year,p_month:month});if(error)throw error;return(data??[]) as PayrollRow[];},
 async listAdvances(yearMonth:string):Promise<PersonnelAdvance[]>{const{data,error}=await createSupabaseBrowserClient().from("personnel_advances").select("*").gte("advance_date",`${yearMonth}-01`).lte("advance_date",`${yearMonth}-31`).order("advance_date",{ascending:false});if(error)throw error;return(data??[]).map((r:any)=>({id:r.id,personnelId:r.personnel_id,advanceDate:r.advance_date,amount:Number(r.amount),notes:r.notes,createdAt:r.created_at}));},
 async createAdvance(personnelId:string,advanceDate:string,amount:number,notes:string|null){const s=createSupabaseBrowserClient();const{data:user,error:ue}=await s.auth.getUser();if(ue)throw ue;const{error}=await s.from("personnel_advances").insert({personnel_id:personnelId,advance_date:advanceDate,amount,notes,created_by:user.user?.id});if(error)throw error;},
 async removeAdvance(id:string){const{error}=await createSupabaseBrowserClient().from("personnel_advances").delete().eq("id",id);if(error)throw error;}
};
