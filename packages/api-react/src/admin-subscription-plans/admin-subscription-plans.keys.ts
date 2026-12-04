import type { ListAdminSubscriptionPlansQuery } from "@template/api-client/admin-subscription-plans";

export const adminSubscriptionPlanKeys = {
  all: ["admin-subscription-plans"] as const,
  lists: () => [...adminSubscriptionPlanKeys.all, "list"] as const,
  list: (query: ListAdminSubscriptionPlansQuery = {}) =>
    [
      ...adminSubscriptionPlanKeys.lists(),
      query.isActive === undefined ? {} : { isActive: query.isActive },
    ] as const,
};
