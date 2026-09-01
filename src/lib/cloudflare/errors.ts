const MISSING_SCHEMA_CODES = ["42P01", "42703", "42883", "PGRST202", "PGRST204", "PGRST205"];
export function isMissingSchemaError(error: { code?: string; message?: string } | null | undefined): boolean {
  if (!error) return false;
  return Boolean(error.code && MISSING_SCHEMA_CODES.includes(error.code));
}
