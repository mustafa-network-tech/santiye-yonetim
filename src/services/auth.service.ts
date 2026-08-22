import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { PERMISSION_KEYS, PermissionKey, Profile, UserPermission, UserRole } from "@/types/auth";
const roleFromDb: Record<string, UserRole> = { site_chief: "site_manager", company_manager: "company_officer", accounting: "accounting", pending: "company_officer" };
const roleToDb: Record<string, string> = { company_officer: "company_manager", accounting: "accounting" };
function split(fullName: string | null): [string,string] { const parts = (fullName ?? "").trim().split(/\s+/).filter(Boolean); return [parts.shift() ?? "", parts.join(" ")]; }
function profile(row: any): Profile { const [firstName,lastName] = split(row.full_name); return { id: row.id, firstName, lastName, phone: "", email: row.email ?? "", avatarUrl: row.avatar_path, role: roleFromDb[row.role] ?? "company_officer", approvalStatus: row.is_approved ? "approved" : "pending", isActive: row.is_approved, approvedBy: row.approved_by, approvedAt: row.approved_at, lastLoginAt: null, createdAt: row.created_at, updatedAt: row.updated_at }; }
const moduleKeys: Record<string, PermissionKey[]> = { projects: PERMISSION_KEYS.filter(k=>k.startsWith("projects.")), work_plans: PERMISSION_KEYS.filter(k=>k.startsWith("work_plans.")), personnel: [...PERMISSION_KEYS.filter(k=>k.startsWith("personnel.")),...PERMISSION_KEYS.filter(k=>k.startsWith("teams."))], attendance: PERMISSION_KEYS.filter(k=>k.startsWith("attendance.")), productions: PERMISSION_KEYS.filter(k=>k.startsWith("productions.")), vehicles: PERMISSION_KEYS.filter(k=>k.startsWith("vehicles.")), inventory: PERMISSION_KEYS.filter(k=>k.startsWith("inventory.")), custody: PERMISSION_KEYS.filter(k=>k.startsWith("assignments.")) };
function permissions(row: any, userId: string): UserPermission[] { const result: UserPermission[] = []; for (const [module, keys] of Object.entries(moduleKeys)) if (row?.[`${module}_write`]) for (const key of keys) if (!key.endsWith(".view")) result.push({ id: `${userId}-${key}`, userId, permissionKey: key, effect: "allow", grantedBy: row.updated_by ?? "", createdAt: row.updated_at ?? "", updatedAt: row.updated_at ?? "" }); return result; }
export const authService = {
  async getCurrentProfile() { const s=createSupabaseBrowserClient(); const {data:a,error:ae}=await s.auth.getUser(); if(ae) throw ae; if(!a.user) return null; const {data,error}=await s.from("profiles").select("*").eq("id",a.user.id).maybeSingle(); if(error) throw error; return data?profile(data):null; },
  async getUserPermissions(userId:string) { const {data,error}=await createSupabaseBrowserClient().from("company_manager_permissions").select("*").eq("user_id",userId).maybeSingle(); if(error) throw error; return permissions(data,userId); },
  async listProfiles() { const {data,error}=await createSupabaseBrowserClient().from("profiles").select("*").order("created_at",{ascending:false}); if(error) throw error; return (data??[]).map(profile); },
  async approveUser(userId:string, role:Extract<UserRole,"company_officer"|"accounting">,_approvedBy:string) { const {error}=await createSupabaseBrowserClient().rpc("assign_user_role",{p_user_id:userId,p_role:roleToDb[role]}); if(error) throw error; },
  async rejectUser(userId:string) { const {error}=await createSupabaseBrowserClient().rpc("assign_user_role",{p_user_id:userId,p_role:"pending"}); if(error) throw error; },
  async setActiveStatus(userId:string,isActive:boolean) { if(isActive) throw new Error("Kullanıcı rolü seçilerek onaylanmalıdır."); const {error}=await createSupabaseBrowserClient().rpc("assign_user_role",{p_user_id:userId,p_role:"pending"}); if(error) throw error; },
  async setUserPermissions(userId:string, values:{permissionKey:string;effect:"allow"|"deny"}[],_grantedBy:string) { const s=createSupabaseBrowserClient(); for(const [module,keys] of Object.entries(moduleKeys)){ const enabled=values.some(v=>v.effect==="allow"&&keys.includes(v.permissionKey as PermissionKey)&&!v.permissionKey.endsWith(".view")); const {error}=await s.rpc("set_company_manager_permission",{p_user_id:userId,p_module:module,p_enabled:enabled}); if(error) throw error; } },
  async updateOwnProfile(_userId:string, updates:{firstName?:string;lastName?:string;phone?:string;avatarUrl?:string|null}) { const current=await authService.getCurrentProfile(); if(!current) throw new Error("Oturum bulunamadı."); const {error}=await createSupabaseBrowserClient().rpc("update_own_profile",{p_full_name:`${updates.firstName??current.firstName} ${updates.lastName??current.lastName}`.trim(),p_job_title:null,p_avatar_path:updates.avatarUrl??current.avatarUrl}); if(error) throw error; },
  async uploadOwnAvatar(userId:string,file:File) {
    if (!["image/jpeg","image/png","image/webp"].includes(file.type)) throw new Error("Profil fotoğrafı JPG, PNG veya WebP olmalıdır.");
    if (file.size > 3 * 1024 * 1024) throw new Error("Profil fotoğrafı en fazla 3 MB olabilir.");
    const s=createSupabaseBrowserClient();
    const path=`${userId}/avatar`;
    const {error}=await s.storage.from("profile-avatars").upload(path,file,{upsert:true,contentType:file.type,cacheControl:"3600"});
    if(error) throw error;
    await authService.updateOwnProfile(userId,{avatarUrl:path});
    return path;
  },
  async getAvatarUrl(path:string) {
    const {data,error}=await createSupabaseBrowserClient().storage.from("profile-avatars").createSignedUrl(path,60*60);
    if(error) throw error;
    return data.signedUrl;
  },
};
