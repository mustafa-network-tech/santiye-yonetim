"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { HardHat } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card";
import { registerSchema, RegisterFormValues } from "@/modules/auth/schemas";
import { createCloudflareClient } from "@/lib/cloudflare/client";

export default function KayitPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<RegisterFormValues>({ resolver: zodResolver(registerSchema) });

  async function onSubmit(values: RegisterFormValues) {
    try {
      const cloudflare = createCloudflareClient();
      const { data, error } = await cloudflare.auth.signUp({
        email: values.email,
        password: values.password,
        options: {
          data: { full_name: `${values.firstName} ${values.lastName}`.trim() },
        },
      });
      if (error) throw error;
      // profiles satÄ±rÄ±, Cloudflare'deki handle_new_user() trigger'Ä± ile otomatik oluÅŸturulur
      // (bkz. cloudflare/schema.sql). Ä°lk kullanÄ±cÄ± otomatik site_manager + approved olur,
      // diÄŸerleri pending olarak baÅŸlar.
      toast.success("HesabÄ±nÄ±z oluÅŸturuldu.");
      router.push("/onay-bekleniyor");
    } catch (err: any) {
      toast.error(err.message ?? "KayÄ±t sÄ±rasÄ±nda bir hata oluÅŸtu.");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground mb-3">
            <HardHat className="h-5.5 w-5.5" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Åantiye YÃ¶netim Sistemi</h1>
          <p className="text-sm text-muted-foreground">Yeni hesap oluÅŸturun</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>KayÄ±t Ol</CardTitle>
            <CardDescription>
              KayÄ±t sonrasÄ± hesabÄ±nÄ±z Åantiye Åefi onayÄ±na gÃ¶nderilir.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="firstName">Ad</Label>
                  <Input id="firstName" {...register("firstName")} />
                  {errors.firstName && <p className="text-xs text-destructive">{errors.firstName.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="lastName">Soyad</Label>
                  <Input id="lastName" {...register("lastName")} />
                  {errors.lastName && <p className="text-xs text-destructive">{errors.lastName.message}</p>}
                </div>
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="email">E-posta</Label>
                <Input id="email" type="email" {...register("email")} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <Label htmlFor="phone">Telefon</Label>
                <Input id="phone" placeholder="05xx xxx xx xx" {...register("phone")} />
                {errors.phone && <p className="text-xs text-destructive">{errors.phone.message}</p>}
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-1.5">
                  <Label htmlFor="password">Åifre</Label>
                  <Input id="password" type="password" {...register("password")} />
                  {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="passwordConfirm">Åifre Tekrar</Label>
                  <Input id="passwordConfirm" type="password" {...register("passwordConfirm")} />
                  {errors.passwordConfirm && (
                    <p className="text-xs text-destructive">{errors.passwordConfirm.message}</p>
                  )}
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Kaydediliyor..." : "KayÄ±t Ol"}
              </Button>
            </form>
            <p className="text-sm text-muted-foreground text-center mt-4">
              Zaten hesabÄ±nÄ±z var mÄ±?{" "}
              <Link href="/giris" className="text-primary font-medium hover:underline">
                GiriÅŸ yapÄ±n
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


