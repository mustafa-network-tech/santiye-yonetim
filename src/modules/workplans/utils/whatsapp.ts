import { DailyWorkPlan, Team, Personnel, Vehicle, Project } from "@/types/domain";
import { formatDate } from "@/lib/utils";

/**
 * Günlük iş planını WhatsApp'a yapıştırılabilir düz metne dönüştürür.
 * Örnek çıktı formatı proje talebinde belirtildiği gibidir.
 */
export function buildWhatsAppText(
  plan: DailyWorkPlan,
  refs: { teams: Team[]; personnel: Personnel[]; vehicles: Vehicle[]; projects: Project[] }
): string {
  const lines: string[] = [];
  lines.push(`${formatDate(plan.date)} GÜNLÜK İŞ PLANI`);
  lines.push("");

  for (const entry of plan.entries) {
    const team = refs.teams.find((t) => t.id === entry.teamId);
    const leader = team?.leaderId ? refs.personnel.find((p) => p.id === team.leaderId) : null;
    const vehicle = entry.vehicleId ? refs.vehicles.find((v) => v.id === entry.vehicleId) : null;
    const project = entry.projectId ? refs.projects.find((p) => p.id === entry.projectId) : null;
    const members = (team?.memberIds ?? [])
      .map((id) => refs.personnel.find((p) => p.id === id))
      .filter((p): p is Personnel => !!p && p.id !== team?.leaderId);

    lines.push(`EKİP: ${team?.name ?? "-"}`);
    lines.push(`Ekip Lideri: ${leader ? `${leader.firstName} ${leader.lastName}` : "-"}`);
    lines.push(`Tel: ${team?.phone ?? leader?.phone ?? "-"}`);
    lines.push("Personel:");
    if (members.length === 0) {
      lines.push("- (kayıtlı üye yok)");
    } else {
      for (const m of members) lines.push(`- ${m.firstName} ${m.lastName}`);
    }
    lines.push("");
    lines.push(`Araç: ${vehicle?.plate ?? "-"}`);
    lines.push(`Proje: ${project?.projectName ?? entry.projectFreeText ?? "-"}`);
    lines.push(`Proje ID: ${project?.projectCode ?? "-"}`);
    lines.push(`Mevki: ${entry.location}`);
    lines.push(`İş: ${entry.taskDescription}`);
    if (entry.notes) lines.push(`Not: ${entry.notes}`);
    lines.push("");
    lines.push("――――――――――――――――――");
    lines.push("");
  }

  return lines.join("\n").trim();
}
