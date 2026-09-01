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
import { loginSchema, LoginFormValues } from "@/modules/auth/schemas";
import { createCloudflareClient } from "@/lib/cloudflare/client";

export default function GirisPage() {
  const router = useRouter();
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<LoginFormValues>({ resolver: zodResolver(loginSchema) });

  async function onSubmit(values: LoginFormValues) {
    try {
      const cloudflare = createCloudflareClient();
      const { error } = await cloudflare.auth.signInWithPassword({
        email: values.email,
        password: values.password,
      });
      if (error) throw error;
      router.push("/dashboard");
    } catch (err: any) {
      toast.error(err.message ?? "GiriÅŸ sÄ±rasÄ±nda bir hata oluÅŸtu.");
    }
  }

  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground mb-3">
            <HardHat className="h-5.5 w-5.5" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Åantiye YÃ¶netim Sistemi</h1>
          <p className="text-sm text-muted-foreground">HesabÄ±nÄ±za giriÅŸ yapÄ±n</p>
        </div>

        <Card>
          <CardHeader>
            <CardTitle>GiriÅŸ Yap</CardTitle>
          </CardHeader>
          <CardContent>
            <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
              <div className="space-y-1.5">
                <Label htmlFor="email">E-posta</Label>
                <Input id="email" type="email" {...register("email")} />
                {errors.email && <p className="text-xs text-destructive">{errors.email.message}</p>}
              </div>
              <div className="space-y-1.5">
                <div className="flex items-center justify-between gap-3">
                  <Label htmlFor="password">Åifre</Label>
                  <Link
                    href="/sifremi-unuttum"
                    className="text-xs font-medium text-primary hover:underline"
                  >
                    Åifremi unuttum
                  </Link>
                </div>
                <Input id="password" type="password" {...register("password")} />
                {errors.password && <p className="text-xs text-destructive">{errors.password.message}</p>}
              </div>
              <Button type="submit" className="w-full" disabled={isSubmitting}>
                {isSubmitting ? "GiriÅŸ yapÄ±lÄ±yor..." : "GiriÅŸ Yap"}
              </Button>
            </form>
            <p className="text-sm text-muted-foreground text-center mt-4">
              HesabÄ±nÄ±z yok mu?{" "}
              <Link href="/kayit" className="text-primary font-medium hover:underline">
                KayÄ±t olun
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    </div>
  );
}


