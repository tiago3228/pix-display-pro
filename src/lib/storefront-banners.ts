type DatabaseError = {
  code?: string | null;
  message?: string | null;
};

function isMissingBannerColumn(error: DatabaseError | null | undefined, column: string): boolean {
  if (!error || !error.message?.includes(column)) return false;
  return error.code === "42703" || error.code === "PGRST204";
}

export function isMissingBannerDurationColumn(error: DatabaseError | null | undefined): boolean {
  return isMissingBannerColumn(error, "duration_seconds");
}

export function isMissingBannerCtaVisibilityColumn(
  error: DatabaseError | null | undefined,
): boolean {
  return isMissingBannerColumn(error, "cta_visible");
}
