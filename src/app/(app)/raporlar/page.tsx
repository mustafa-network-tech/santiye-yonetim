"use client";

import { useState } from "react";
import { FolderKanban, Users, UsersRound, Truck, Package, Wrench, Download } from "lucide-react";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "@/components/shared/page-header";
import { toast } from "sonner";
import { reportsService, ReportKey } from "@/services/reports.service";

const REPORTS: Array<{ key: ReportKey; title: string; description: string; icon: typeof FolderKanban }> = [
  { key: "project_status", title: "Proje Durum Raporu", description: "Kategori ve duruma göre proje dağılımı", icon: FolderKanban },
  { key: "attendance", title: "Personel Puantaj Raporu", description: "Seçilen dönem için devam/izin özeti", icon: Users },
  { key: "team_performance", title: "Ekip Performansı", description: "Ekip bazında tamamlanan iş özeti", icon: UsersRound },
  { key: "vehicle", title: "Araç Raporu", description: "Filo durumu, bakım ve muayene özeti", icon: Truck },
  { key: "stock", title: "Stok Raporu", description: "Malzeme stok seviyeleri ve hareketleri", icon: Package },
  { key: "assignment", title: "Zimmet Raporu", description: "Aktif ve iade edilmiş zimmetler", icon: Wrench },
];

export default function RaporlarPage() {
  const [startDate, setStartDate] = useState(() => {
    const d = new Date();
    d.setDate(1);
    return d.toISOString().slice(0, 10);
  });
  const [endDate, setEndDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [exporting, setExporting] = useState<ReportKey | null>(null);

  async function handleExport(reportKey: ReportKey) {
    setExporting(reportKey);
    try {
      await reportsService.export(reportKey, startDate, endDate);
      toast.success("Excel raporu indirildi.");
    } catch (error) {
      toast.error(error instanceof Error ? error.message : "Rapor oluşturulamadı.");
    } finally {
      setExporting(null);
    }
  }

  return (
    <div>
      <PageHeader title="Raporlar" description="Operasyonel özet raporlar" />

      <Card className="mb-6">
        <CardContent className="pt-5 flex flex-col sm:flex-row gap-3 items-end">
          <div className="space-y-1.5 flex-1">
            <Label className="text-xs">Başlangıç Tarihi</Label>
            <Input type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
          </div>
          <div className="space-y-1.5 flex-1">
            <Label className="text-xs">Bitiş Tarihi</Label>
            <Input type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
          </div>
        </CardContent>
      </Card>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
        {REPORTS.map((r) => (
          <Card key={r.key}>
            <CardHeader className="pb-2">
              <div className="flex items-center gap-2.5">
                <div className="flex h-9 w-9 items-center justify-center rounded-md bg-primary/10 text-primary shrink-0">
                  <r.icon className="h-4.5 w-4.5" />
                </div>
                <CardTitle>{r.title}</CardTitle>
              </div>
            </CardHeader>
            <CardContent>
              <CardDescription className="mb-3">{r.description}</CardDescription>
              <Button variant="outline" size="sm" className="w-full" disabled={exporting !== null} onClick={() => handleExport(r.key)}>
                <Download className="h-3.5 w-3.5" /> {exporting === r.key ? "Hazırlanıyor..." : "Dışa Aktar"}
              </Button>
            </CardContent>
          </Card>
        ))}
      </div>
    </div>
  );
}
