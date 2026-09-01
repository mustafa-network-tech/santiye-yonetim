"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { createCloudflareClient } from "@/lib/cloudflare/client";
import {
  updatePasswordSchema,
  type UpdatePasswordFormValues,
} from "@/modules/auth/schemas";

export function UpdatePasswordForm() {
  const router = useRouter();
  const [sessionState, setSessionState] = useState<"checking" | "valid" | "invalid">(
    "checking"
  );
  const {
    register,
    handleSubmit,
    formState: { errors, isSubmitting },
  } = useForm<UpdatePasswordFormValues>({
    resolver: zodResolver(updatePasswordSchema),
    defaultValues: { password: "", passwordConfirm: "" },
  });

  useEffect(() => {
    const cloudflare = createCloudflareClient();
    void cloudflare.auth.getUser().then(({ data }) => {
      setSessionState(data.user ? "valid" : "invalid");
    });
  }, []);

  async function onSubmit(values: UpdatePasswordFormValues) {
    const cloudflare = createCloudflareClient();
    const { error } = await cloudflare.auth.updateUser({ password: values.password });

    if (error) {
      toast.error("Åifre gÃ¼ncellenemedi. BaÄŸlantÄ± geÃ§ersiz veya sÃ¼resi dolmuÅŸ olabilir.");
      return;
    }

    await cloudflare.auth.signOut();
    toast.success("Åifreniz gÃ¼ncellendi. Yeni ÅŸifrenizle giriÅŸ yapabilirsiniz.");
    router.replace("/giris");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Yeni Åifre Belirle</CardTitle>
        <CardDescription>
          HesabÄ±nÄ±z iÃ§in en az 8 karakterli yeni bir ÅŸifre belirleyin.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sessionState === "invalid" ? (
          <div className="space-y-4">
            <p className="text-sm text-destructive">
              Åifre sÄ±fÄ±rlama baÄŸlantÄ±sÄ± geÃ§ersiz veya sÃ¼resi dolmuÅŸ.
            </p>
            <Button asChild className="w-full">
              <Link href="/sifremi-unuttum">Yeni baÄŸlantÄ± iste</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">Yeni Åifre</Label>
              <Input
                id="password"
                type="password"
                autoComplete="new-password"
                disabled={sessionState !== "valid"}
                {...register("password")}
              />
              {errors.password && (
                <p className="text-xs text-destructive">{errors.password.message}</p>
              )}
            </div>
            <div className="space-y-1.5">
              <Label htmlFor="passwordConfirm">Yeni Åifre Tekrar</Label>
              <Input
                id="passwordConfirm"
                type="password"
                autoComplete="new-password"
                disabled={sessionState !== "valid"}
                {...register("passwordConfirm")}
              />
              {errors.passwordConfirm && (
                <p className="text-xs text-destructive">
                  {errors.passwordConfirm.message}
                </p>
              )}
            </div>
            <Button
              type="submit"
              className="w-full"
              disabled={isSubmitting || sessionState !== "valid"}
            >
              {isSubmitting ? "GÃ¼ncelleniyor..." : "Åifreyi GÃ¼ncelle"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}


