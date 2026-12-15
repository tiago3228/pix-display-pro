export function matchesStoreDeletionSlugConfirmation(enteredValue: string, storeSlug: string) {
  const normalizedSlug = storeSlug.trim().toLowerCase();
  return normalizedSlug.length > 0 && enteredValue.trim().toLowerCase() === normalizedSlug;
}
