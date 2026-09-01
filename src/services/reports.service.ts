import { createCloudflareClient } from "@/lib/cloudflare/client";

export type ReportKey =
  | "project_status"
  | "attendance"
  | "team_performance"
  | "vehicle"
  | "stock"
  | "assignment";

type ReportRow = Record<string, string | number | boolean | null | undefined>;

const reportNames: Record<ReportKey, string> = {
  project_status: "proje-durum-raporu",
  attendance: "personel-puantaj-raporu",
  team_performance: "ekip-is-plani-raporu",
  vehicle: "arac-raporu",
  stock: "stok-raporu",
  assignment: "zimmet-raporu",
};

const statusLabels: Record<string, string> = {
  waiting: "Bekliyor",
  in_progress: "Devam Ediyor",
  excavation_permit_waiting: "KazÄ± Ä°zni Bekliyor",
  priority: "Ã–ncelikli",
  delayed: "GecikmiÅŸ",
  completed: "TamamlandÄ±",
  worked: "Ã‡alÄ±ÅŸtÄ±",
  absent: "Gelmedi",
  unexcused_absence: "Mazeretsiz DevamsÄ±z",
  leave: "Ä°zinli",
  medical_report: "Raporlu",
  weekly_rest: "Hafta Tatili",
};

function ensureDateRange(startDate: string, endDate: string) {
  if (!startDate || !endDate || startDate > endDate) {
    throw new Error("GeÃ§erli bir baÅŸlangÄ±Ã§ ve bitiÅŸ tarihi seÃ§in.");
  }
}

function safeDate(value: string | null | undefined) {
  if (!value) return "";
  return new Intl.DateTimeFormat("tr-TR").format(new Date(`${value.slice(0, 10)}T12:00:00`));
}

async function downloadWorkbook(
  title: string,
  startDate: string,
  endDate: string,
  sheets: Array<{ name: string; rows: ReportRow[] }>,
) {
  const { Workbook } = await import("exceljs");
  const workbook = new Workbook();
  workbook.creator = "Åantiye YÃ¶netim Sistemi";
  workbook.created = new Date();

  for (const sheetData of sheets) {
    const sheet = workbook.addWorksheet(sheetData.name.slice(0, 31));
    const rows = sheetData.rows;
    if (!rows.length) {
      sheet.addRow(["SeÃ§ilen tarih aralÄ±ÄŸÄ±nda kayÄ±t bulunamadÄ±."]);
      continue;
    }
    const headers = Object.keys(rows[0]);
    sheet.columns = headers.map((header) => ({
      header,
      key: header,
      width: Math.min(45, Math.max(14, header.length + 4)),
    }));
    rows.forEach((row) => sheet.addRow(row));
    sheet.getRow(1).font = { bold: true, color: { argb: "FFFFFFFF" } };
    sheet.getRow(1).fill = { type: "pattern", pattern: "solid", fgColor: { argb: "FF1F4E78" } };
    sheet.autoFilter = { from: { row: 1, column: 1 }, to: { row: 1, column: headers.length } };
    sheet.views = [{ state: "frozen", ySplit: 1 }];
    sheet.eachRow((row) => {
      row.alignment = { vertical: "top", wrapText: true };
    });
  }

  const buffer = await workbook.xlsx.writeBuffer();
  const blob = new Blob([buffer], {
    type: "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
  });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement("a");
  anchor.href = url;
  anchor.download = `${title}-${startDate}-${endDate}.xlsx`;
  anchor.click();
  URL.revokeObjectURL(url);
}

export const reportsService = {
  async export(key: ReportKey, startDate: string, endDate: string) {
    ensureDateRange(startDate, endDate);
    const cloudflare = createCloudflareClient();
    let sheets: Array<{ name: string; rows: ReportRow[] }> = [];

    if (key === "project_status") {
      const { data, error } = await cloudflare
        .from("projects")
        .select("*")
        .gte("created_at", `${startDate}T00:00:00`)
        .lte("created_at", `${endDate}T23:59:59`)
        .order("created_at");
      if (error) throw error;
      sheets = [{
        name: "Projeler",
        rows: (data ?? []).map((row: any) => ({
          "Proje Kodu": row.project_code,
          "Proje AdÄ±": row.name,
          Kategori: row.project_type,
          Durum: statusLabels[row.status] ?? row.status,
          Konum: row.location,
          Ekip: row.team_name,
          "AlÄ±nma Tarihi": safeDate(row.received_at),
          "Tamamlanma Tarihi": safeDate(row.completed_at),
          "Açıklama": row.progress_notes ?? row.description,
        })),
      }];
    } else if (key === "attendance") {
      const [{ data: records, error }, { data: personnel, error: personnelError }] = await Promise.all([
        cloudflare.from("attendance_records").select("*").gte("attendance_date", startDate).lte("attendance_date", endDate).order("attendance_date"),
        cloudflare.from("personnel").select("id,full_name,job_title").order("full_name"),
      ]);
      if (error) throw error;
      if (personnelError) throw personnelError;
      const names = new Map<string, any>((personnel ?? []).map((person: any) => [person.id, person]));
      sheets = [{
        name: "Puantaj",
        rows: (records ?? []).map((row: any) => ({
          Tarih: safeDate(row.attendance_date),
          Personel: names.get(row.personnel_id)?.full_name ?? row.personnel_id,
          "Görev": names.get(row.personnel_id)?.job_title,
          Durum: statusLabels[row.status] ?? row.status,
        })),
      }];
    } else if (key === "team_performance") {
      const { data, error } = await cloudflare
        .from("daily_work_plan_teams")
        .select("*,daily_work_plans!inner(plan_date),daily_work_plan_team_members(full_name,is_chief)")
        .gte("daily_work_plans.plan_date", startDate)
        .lte("daily_work_plans.plan_date", endDate)
        .order("plan_date", { referencedTable: "daily_work_plans" });
      if (error) throw error;
      sheets = [{
        name: "Ekip Ä°ÅŸ PlanlarÄ±",
        rows: (data ?? []).map((row: any) => ({
          Tarih: safeDate(row.daily_work_plans?.plan_date),
          "Ekip TÃ¼rÃ¼": row.team_type,
          "Ekip BaÅŸÄ±": row.chief_name,
          Personeller: (row.daily_work_plan_team_members ?? []).map((member: any) => member.full_name).join(", "),
          "Araç": row.vehicle_plate,
          "Proje Kodu": row.project_code,
          Proje: row.project_name,
        })),
      }];
    } else if (key === "vehicle") {
      const { data, error } = await cloudflare.from("vehicles").select("*").order("plate");
      if (error) throw error;
      sheets = [{
        name: "AraÃ§lar",
        rows: (data ?? []).map((row: any) => ({
          Plaka: row.plate,
          Marka: row.brand,
          Model: row.model,
          Kilometre: Number(row.current_km),
          "Muayene Tarihi": safeDate(row.inspection_date),
          "Sigorta Tarihi": safeDate(row.insurance_date),
          Not: row.notes,
        })),
      }];
    } else if (key === "stock") {
      const [{ data: materials, error }, { data: movements, error: movementError }] = await Promise.all([
        cloudflare.from("inventory_materials").select("*").order("material_name"),
        cloudflare.from("inventory_movements").select("*,inventory_materials(material_name,material_code,unit)").gte("created_at", `${startDate}T00:00:00`).lte("created_at", `${endDate}T23:59:59`).order("created_at"),
      ]);
      if (error) throw error;
      if (movementError) throw movementError;
      sheets = [
        {
          name: "GÃ¼ncel Stok",
          rows: (materials ?? []).map((row: any) => ({
            Kod: row.material_code,
            Malzeme: row.material_name,
            Birim: row.unit,
            "Stok MiktarÄ±": Number(row.stock_quantity),
            Not: row.notes,
          })),
        },
        {
          name: "Stok Hareketleri",
          rows: (movements ?? []).map((row: any) => ({
            Tarih: safeDate(row.created_at),
            Kod: row.inventory_materials?.material_code,
            Malzeme: row.inventory_materials?.material_name,
            Hareket: row.movement_type === "in" ? "GiriÅŸ" : "Ã‡Ä±kÄ±ÅŸ",
            Miktar: Number(row.quantity),
            "Hareket SonrasÄ±": Number(row.balance_after),
            "Açıklama": row.description ?? row.usage_location,
          })),
        },
      ];
    } else {
      const [{ data: balances, error }, { data: movements, error: movementError }] = await Promise.all([
        cloudflare.from("inventory_custody_balances").select("*,inventory_materials(material_name,material_code,unit)").order("updated_at"),
        cloudflare.from("inventory_custody_movements").select("*,inventory_materials(material_name,material_code,unit)").gte("created_at", `${startDate}T00:00:00`).lte("created_at", `${endDate}T23:59:59`).order("created_at"),
      ]);
      if (error) throw error;
      if (movementError) throw movementError;
      const incidents = await cloudflare
        .from("inventory_custody_incidents")
        .select("*,inventory_materials(material_name,material_code,unit)")
        .gte("created_at", `${startDate}T00:00:00`)
        .lte("created_at", `${endDate}T23:59:59`)
        .order("created_at");
      if (incidents.error && !["42P01", "PGRST205"].includes(incidents.error.code)) throw incidents.error;
      sheets = [
        {
          name: "Aktif Zimmetler",
          rows: (balances ?? []).map((row: any) => ({
            Kod: row.inventory_materials?.material_code,
            Malzeme: row.inventory_materials?.material_name,
            "Zimmet Sahibi": row.holder_name,
            "Tür": row.holder_type === "personnel" ? "Personel" : "Ekip",
            Miktar: Number(row.quantity),
            "Son GÃ¼ncelleme": safeDate(row.updated_at),
          })),
        },
        {
          name: "Zimmet Hareketleri",
          rows: (movements ?? []).map((row: any) => ({
            Tarih: safeDate(row.created_at),
            Malzeme: row.inventory_materials?.material_name,
            Kaynak: row.from_name,
            Hedef: row.to_name,
            Miktar: Number(row.quantity),
            "Açıklama": row.notes,
          })),
        },
        {
          name: "KayÄ±p HasarlÄ±",
          rows: (incidents.data ?? []).map((row: any) => ({
            Tarih: safeDate(row.created_at),
            Malzeme: row.inventory_materials?.material_name,
            "Zimmet Sahibi": row.holder_name,
            Durum: row.status === "lost" ? "KayÄ±p" : "HasarlÄ±",
            Miktar: Number(row.quantity),
            "Açıklama": row.condition_note,
          })),
        },
      ];
    }

    await downloadWorkbook(reportNames[key], startDate, endDate, sheets);
  },
};
