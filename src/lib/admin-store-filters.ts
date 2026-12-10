export type AdminStoreSituation = "all" | "active" | "trial" | "paying" | "none" | "inactive";

export type AdminStoreSituationData = {
  isActive: boolean;
  trialActive: boolean;
  subscription: { status: string } | null;
};

export function matchesAdminStoreSituation(
  store: AdminStoreSituationData,
  situation: AdminStoreSituation,
): boolean {
  if (situation === "all") return true;
  if (situation === "active") return store.isActive;
  if (situation === "trial") return store.trialActive;
  if (situation === "paying") {
    return (
      !store.trialActive && ["authorized", "active"].includes(store.subscription?.status ?? "")
    );
  }
  if (situation === "none") return !store.trialActive && !store.subscription;
  return !store.isActive;
}
