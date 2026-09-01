import { redirect } from "next/navigation";
import { AppShell } from "@/components/layout/app-shell";
import { getSessionUser } from "@/lib/cloudflare/server";

export default async function AppLayout({ children }: { children: React.ReactNode }) {
  const user = await getSessionUser();
  if (!user) redirect("/giris");
  if (!user.is_approved || user.role === "pending") redirect("/onay-bekleniyor");
  return <AppShell>{children}</AppShell>;
}
