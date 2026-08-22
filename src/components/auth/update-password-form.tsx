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
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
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
    const supabase = createSupabaseBrowserClient();
    void supabase.auth.getUser().then(({ data }) => {
      setSessionState(data.user ? "valid" : "invalid");
    });
  }, []);

  async function onSubmit(values: UpdatePasswordFormValues) {
    const supabase = createSupabaseBrowserClient();
    const { error } = await supabase.auth.updateUser({ password: values.password });

    if (error) {
      toast.error("Şifre güncellenemedi. Bağlantı geçersiz veya süresi dolmuş olabilir.");
      return;
    }

    await supabase.auth.signOut();
    toast.success("Şifreniz güncellendi. Yeni şifrenizle giriş yapabilirsiniz.");
    router.replace("/giris");
    router.refresh();
  }

  return (
    <Card>
      <CardHeader>
        <CardTitle>Yeni Şifre Belirle</CardTitle>
        <CardDescription>
          Hesabınız için en az 8 karakterli yeni bir şifre belirleyin.
        </CardDescription>
      </CardHeader>
      <CardContent>
        {sessionState === "invalid" ? (
          <div className="space-y-4">
            <p className="text-sm text-destructive">
              Şifre sıfırlama bağlantısı geçersiz veya süresi dolmuş.
            </p>
            <Button asChild className="w-full">
              <Link href="/sifremi-unuttum">Yeni bağlantı iste</Link>
            </Button>
          </div>
        ) : (
          <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
            <div className="space-y-1.5">
              <Label htmlFor="password">Yeni Şifre</Label>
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
              <Label htmlFor="passwordConfirm">Yeni Şifre Tekrar</Label>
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
              {isSubmitting ? "Güncelleniyor..." : "Şifreyi Güncelle"}
            </Button>
          </form>
        )}
      </CardContent>
    </Card>
  );
}
