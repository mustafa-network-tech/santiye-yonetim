// Aşama 5 migration'ı canlı veritabanına uygulanmadan da uygulamanın çalışması için
// eksik tablo/kolon/RPC hatalarını tanıyan ortak yardımcı.
// (Aşama 4'te projects.service.ts içinde kullanılan yaklaşımla aynıdır.)

const MISSING_SCHEMA_CODES = ["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"];

export function isMissingSchemaError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  if (error.code && MISSING_SCHEMA_CODES.includes(error.code)) return true;
  const message = (error.message ?? "").toLowerCase();
  return (
    message.includes("does not exist") ||
    message.includes("could not find the function") ||
    message.includes("schema cache")
  );
}
