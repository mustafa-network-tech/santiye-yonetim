"use client";

import { useState } from "react";
import Link from "next/link";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCloudflareClient } from "@/lib/cloudflare/client";
import {
  forgotPasswordSchema,
  type ForgotPasswordFormValues,
} from "@/modules/auth/schemas";

export function ForgotPasswordForm() {
  const [sent, setSent] = useState(false);
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<ForgotPasswordFormValues>({
    resolver: zodResolver(forgotPasswordSchema),
    defaultValues: { email: "" },
  });

  async function onSubmit(values: ForgotPasswordFormValues) {
    const cloudflare = createCloudflareClient();
    const { error } = await cloudflare.auth.resetPasswordForEmail(values.email, {
      redirectTo: `${window.location.origin}/auth/callback?next=/sifre-guncelle`,
    });

    if (error) {
      toast.error("Åifre sÄ±fÄ±rlama baÄŸlantÄ±sÄ± gÃ¶nderilemedi.");
      return;
    }

    setSent(true);
    toast.success("Åifre sÄ±fÄ±rlama baÄŸlantÄ±sÄ± gÃ¶nderildi.");
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Åifremi Unuttum</CardTitle>
        <CardDescription>
          HesabÄ±nÄ±za baÄŸlÄ± e-posta adresine gÃ¼venli bir sÄ±fÄ±rlama baÄŸlantÄ±sÄ± gÃ¶ndereceÄŸiz.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sent ? (
          <div className="space-y-4">
            <p className="text-sm text-muted-foreground">
              Hesap bulunuyorsa e-posta gÃ¶nderildi. Gelen kutunuzu ve spam klasÃ¶rÃ¼nÃ¼ kontrol edin.
            </p>
            <Button asChild variant="outline" className="w-full">
              <Link href="/giris">GiriÅŸ sayfasÄ±na dÃ¶n</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="email">E-posta</Label>
              <Input
                id="email"
                type="email"
                autoComplete="email"
                {...register("email")}
              />
              {errors.email && (
                <p className="text-xs text-destructive">{errors.email.message}</p>
              )}
            </div>
            <Button type="submit" className="w-full" disabled={isSubmitting}>
              {isSubmitting ? "GÃ¶nderiliyor..." : "SÄ±fÄ±rlama BaÄŸlantÄ±sÄ± GÃ¶nder"}
            </Button>
            <Button asChild variant="ghost" className="w-full">
              <Link href="/giris">GiriÅŸ sayfasÄ±na dÃ¶n</Link>
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}


