import { HardHat } from "lucide-react";
import { ForgotPasswordForm } from "@/components/auth/forgot-password-form";

export const metadata = {
  title: "Şifremi Unuttum | Şantiye Yönetim Sistemi",
};

export default function SifremiUnuttumPage() {
  return (
    <div className="min-h-screen flex items-center justify-center bg-muted/30 px-4 py-10">
      <div className="w-full max-w-sm">
        <div className="flex flex-col items-center mb-6">
          <div className="flex h-11 w-11 items-center justify-center rounded-md bg-primary text-primary-foreground mb-3">
            <HardHat className="h-5.5 w-5.5" />
          </div>
          <h1 className="text-lg font-semibold text-foreground">Şantiye Yönetim Sistemi</h1>
          <p className="text-sm text-muted-foreground">Hesabınıza yeniden erişin</p>
        </div>
        <ForgotPasswordForm />
      </div>
    </div>
  );
}
