type DatabaseError = {
  code?: string | null;
  message?: string | null;
};

export function isMissingBannerDurationColumn(error: DatabaseError | null | undefined): boolean {
  if (!error || !error.message?.includes("duration_seconds")) return false;
  return error.code === "42703" || error.code === "PGRST204";
}
