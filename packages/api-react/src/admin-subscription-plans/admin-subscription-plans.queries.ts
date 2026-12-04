import {
  adminSubscriptionPlansOperations as operations,
  type AdminSubscriptionPlansClient,
  type ListAdminSubscriptionPlansQuery,
} from "@template/api-client/admin-subscription-plans";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminSubscriptionPlanKeys as keys } from "./admin-subscription-plans.keys";

export const adminSubscriptionPlansQueryOptions = (
  client: AdminSubscriptionPlansClient,
  query: ListAdminSubscriptionPlansQuery = {},
) =>
  getQueryOptions(operations.list, {
    queryKey: keys.list(query),
    queryFn: ({ signal }) => client.list(query, { signal }),
  });
