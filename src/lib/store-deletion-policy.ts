export type StoreSubscriptionForDeletion = {
  plan: string;
  status: string;
};

export function hasBlockingProSubscription(
  subscriptions: readonly StoreSubscriptionForDeletion[],
  liveStatuses: readonly string[],
): boolean {
  const liveStatusSet = new Set(liveStatuses);
  return subscriptions.some(
    (subscription) => subscription.plan === "pro" && liveStatusSet.has(subscription.status),
  );
}
