import Link from "next/link";
import { Clock } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card, CardContent } from "@/components/ui/card";

export default function OnayBekleniyorPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4">
      <Card className="w-full max-w-md">
        <CardContent className="pt-8 pb-8 flex flex-col items-center text-center gap-3">
          <div className="flex h-14 w-14 items-center justify-center rounded-full bg-warning/10 text-warning">
            <Clock className="h-7 w-7" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">
            Hesabınız oluşturuldu. Şantiye Şefi onayı bekleniyor.
          </h1>
          <p className="text-sm text-muted-foreground">
            Onay tamamlandığında sisteme giriş yapabileceksiniz. Sorularınız için şantiye
            yönetimiyle iletişime geçebilirsiniz.
          </p>
          <Button asChild variant="outline" className="mt-2">
            <Link href="/giris">Giriş sayfasına dön</Link>
          </Button>
        </CardContent>
      </Card>
    </div>
  );
}
