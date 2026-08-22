import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const supabase = createSupabaseServerClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect("/giris");
  }

  const { data: profile } = await supabase
    .from("profiles")
    .select("role,is_approved")
    .eq("id", user.id)
    .maybeSingle();

  if (!profile?.is_approved || profile.role === "pending") {
    redirect("/onay-bekleniyor");
  }

  return <AppShell>{children}</AppShell>;
}
