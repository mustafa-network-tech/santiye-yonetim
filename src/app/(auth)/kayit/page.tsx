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
          data: {
            full_name: `${values.firstName} ${values.lastName}`.trim(),
            phone: values.phone,
          },
        },
      });
      if (error) throw error;
      if (data?.isFirstUser) {
        toast.success("İlk yönetici hesabı oluşturuldu. Hoş geldiniz!");
        router.push("/dashboard");
      } else {
        toast.success("Hesabınız oluşturuldu ve Şantiye Şefi onayına gönderildi.");
        router.push("/onay-bekleniyor");
      }
    } catch (err: any) {
      toast.error(err.message ?? "Kayıt sırasında bir hata oluştu.");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-md">
        <div className="flex flex-col items-center mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground mb-3">
            <HardHat className="h-5.5 w-5.5" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Şantiye Yönetim Sistemi</h1>
          <p className="text-sm text-muted-foreground">Yeni hesap oluşturun</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>Kayıt Ol</CardTitle>
            <CardDescription>
              İlk kayıt Şantiye Şefi olarak açılır. Sonraki hesaplar yönetici onayına gönderilir.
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
                  <Label htmlFor="password">Şifre</Label>
                  <Input id="password" type="password" {...register("password")} />
                  {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
                </div>
                <div className="space-y-1.5">
                  <Label htmlFor="passwordConfirm">Şifre Tekrar</Label>
                  <Input id="passwordConfirm" type="password" {...register("passwordConfirm")} />
                  {errors.passwordConfirm && (
                    <p className="text-xs text-destructive">{errors.passwordConfirm.message}</p>
                  )}
                </div>
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "Kaydediliyor..." : "Kayıt Ol"}
              </Button>
            </form>
            <p className="text-sm text-muted-foreground text-center mt-4">
              Zaten hesabınız var mı?{" "}
              <Link href="/giris" className="text-primary font-medium hover:underline">
                Giriş yapın
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


