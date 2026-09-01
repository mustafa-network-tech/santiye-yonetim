"use client";

import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { Badge } from "@/components/ui/badge";
import { PageHeader } from "@/components/shared/page-header";

export default function AyarlarPage() {
  return (
    <div>
      <PageHeader title="Ayarlar" description="Sistem ve bağlantı bilgileri" />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Veri Modu</CardTitle>
            <CardDescription>Uygulamanın çalıştığı veri kaynağı</CardDescription>
          </CardHeader>
          <CardContent className="space-y-2">
            <div className="flex items-center justify-between text-sm">
              <span className="text-muted-foreground">Aktif Mod</span>
              <Badge variant="success">Cloudflare D1</Badge>
            </div>
            <p className="text-xs text-muted-foreground">
              Uygulama Cloudflare Workers üzerinde çalışır; veriler D1 binding&apos;i üzerinden saklanır.
            </p>
          </CardContent>
        </Card>

        <Card>
          <CardHeader>
            <CardTitle>Sistem Bilgisi</CardTitle>
          </CardHeader>
          <CardContent className="space-y-2 text-sm">
            <div className="flex justify-between"><span className="text-muted-foreground">Uygulama</span><span className="text-foreground">Şantiye Yönetim Sistemi v1.0</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Framework</span><span className="text-foreground">Next.js 15 / OpenNext</span></div>
            <div className="flex justify-between"><span className="text-muted-foreground">Veritabanı</span><span className="text-foreground">Cloudflare D1 (SQLite)</span></div>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}
