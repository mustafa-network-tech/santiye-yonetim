import { DailyWorkPlan,Personnel,Vehicle,Project } from "@/types/domain";
import { formatDate } from "@/lib/utils";
export function buildWhatsAppText(plan:DailyWorkPlan,refs:{personnel:Personnel[];vehicles:Vehicle[];projects:Project[]}):string{
 const lines=[`${formatDate(plan.date)} GÜNLÜK İŞ PLANI`,""];
 for(const e of plan.entries){const leader=refs.personnel.find(p=>p.id===e.leaderPersonnelId),members=e.memberPersonnelIds.map(id=>refs.personnel.find(p=>p.id===id)).filter((p):p is Personnel=>!!p),vehicle=refs.vehicles.find(v=>v.id===e.vehicleId),project=refs.projects.find(p=>p.id===e.projectId);lines.push(`EKİP: ${e.teamType||"-"}`,`Ekip Başı: ${leader?`${leader.firstName} ${leader.lastName}${leader.position?` (${leader.position})`:""}`:"-"}`,`Tel: ${leader?.phone||"-"}`,"Personel:");if(!members.length)lines.push("- Kayıtlı üye yok");else members.forEach(p=>lines.push(`- ${p.firstName} ${p.lastName}${p.position?` (${p.position})`:""}`));lines.push("",`Araç: ${vehicle?.plate||"-"}`,`Proje: ${project?.projectName||e.projectFreeText||"-"}`,`Proje ID: ${project?.projectCode||"-"}`,`Mevki: ${e.location}`,`İş: ${e.taskDescription}`);if(e.notes)lines.push(`Not: ${e.notes}`);lines.push("","──────────────────","");}
 if(plan.absences.length){lines.push("İZİNLİ / RAPORLU PERSONEL:");plan.absences.forEach(a=>lines.push(`- ${a.fullName} · ${a.status==="leave"?"İzinli":"Raporlu"}`));}
 return lines.join("\n").trim();
}
