import { createClient } from "@supabase/supabase-js";

/**
 * SADECE server-side (route handler / server action) içinde kullanılmalıdır.
 * SUPABASE_SERVICE_ROLE_KEY tarayıcıya asla gönderilmemelidir -- bu yüzden
 * NEXT_PUBLIC_ prefix'i kullanılmaz.
 *
 * Kullanım alanı örneği: "Kullanıcı Yönetimi" ekranında Şantiye Şefi'nin
 * yeni bir personel için doğrudan Supabase Auth kullanıcısı oluşturması
 * gerektiğinde (bkz. src/app/api/admin/users/route.ts placeholder'ı).
 */
export function createSupabaseAdminClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;

  if (!url || !serviceRoleKey) {
    throw new Error(
      "SUPABASE_SERVICE_ROLE_KEY tanımlı değil. Bu client yalnızca server-side admin " +
        "işlemleri (ör. kullanıcı oluşturma) için gereklidir ve .env.local içine eklenmelidir."
    );
  }

  return createClient(url, serviceRoleKey, {
    auth: { autoRefreshToken: false, persistSession: false },
  });
}
