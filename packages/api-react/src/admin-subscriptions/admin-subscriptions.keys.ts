import type {
  AdminSubscriptionDetailQuery,
  ListAdminSubscriptionsQuery,
} from "@template/api-client/admin-subscriptions";

export const adminSubscriptionKeys = {
  all: ["admin-subscriptions"] as const,
  lists: () => [...adminSubscriptionKeys.all, "list"] as const,
  list: (query: Omit<ListAdminSubscriptionsQuery, "cursor">) =>
    [...adminSubscriptionKeys.lists(), normalize(query)] as const,
  details: () => [...adminSubscriptionKeys.all, "detail"] as const,
  detail: (subscriptionId: string, query: AdminSubscriptionDetailQuery = {}) =>
    [
      ...adminSubscriptionKeys.details(),
      subscriptionId,
      normalize(query),
    ] as const,
};

/** Drops unset filters so equivalent queries share a key. */
function normalize<T extends object>(query: T): T {
  return Object.fromEntries(
    Object.entries(query).filter(
      ([, value]) => value !== undefined && value !== "",
    ),
  ) as T;
}
