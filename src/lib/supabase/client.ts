import { createBrowserClient } from "@supabase/ssr";

/** Tarayıcı tarafındaki ortak Supabase istemcisi. */
export function createSupabaseBrowserClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const anonKey = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;
  if (!url || !anonKey) {
    throw new Error("Supabase bağlantı değişkenleri eksik. .env.local dosyasını kontrol edin.");
  }
  return createBrowserClient(url, anonKey);
}
