import { createServerClient, type CookieOptions } from "@supabase/ssr";
import { cookies } from "next/headers";

/**
 * Server component / route handler / server action içinde kullanılacak Supabase istemcisi.
 * Auth cookie'lerini Next.js cookies() API'si üzerinden okur/yazar.
 *
 * NOT: Kullanıcı oluşturma gibi admin işlemleri SERVICE ROLE KEY gerektirir ve
 * bu key ASLA client'a sızdırılmamalıdır. Böyle işlemler için ayrı bir
 * server-only admin client (bkz. admin.ts) kullanılmalıdır.
 */
export function createSupabaseServerClient() {
  const cookieStore = cookies();
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

  if (!url || !anonKey) {
    throw new Error("Supabase env değişkenleri eksik (.env.local kontrol edin).");
  }

  return createServerClient(url, anonKey, {
    cookies: {
      get(name: string) {
        return cookieStore.get(name)?.value;
      },
      set(name: string, value: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value, ...options });
        } catch {
          // Server Component içinden çağrıldığında set edilemeyebilir;
          // middleware.ts session'ı yeniler, bu güvenle yutulabilir.
        }
      },
      remove(name: string, options: CookieOptions) {
        try {
          cookieStore.set({ name, value: "", ...options });
        } catch {
          // bkz. yukarıdaki not
        }
      },
    },
  });
}
