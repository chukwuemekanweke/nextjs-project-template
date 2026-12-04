import {
  adminSubscriptionsOperations as operations,
  type AdminSubscriptionDetailQuery,
  type AdminSubscriptionsClient,
  type ListAdminSubscriptionsQuery,
} from "@template/api-client/admin-subscriptions";
import { getInfiniteQueryOptions } from "../query-client/get-infinite-query-options";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminSubscriptionKeys as keys } from "./admin-subscriptions.keys";

/** Cursor-paged list: each page continues from the previous `nextCursor`. */
export const adminSubscriptionsListQueryOptions = (
  client: AdminSubscriptionsClient,
  query: Omit<ListAdminSubscriptionsQuery, "cursor">,
) =>
  getInfiniteQueryOptions(operations.list, {
    initialPageParam: undefined as string | undefined,
    queryKey: keys.list(query),
    queryFn: ({ pageParam, signal }) =>
      client.list({ ...query, cursor: pageParam }, { signal }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

export const adminSubscriptionDetailQueryOptions = (
  client: AdminSubscriptionsClient,
  subscriptionId: string,
  query: AdminSubscriptionDetailQuery = {},
) =>
  getQueryOptions(operations.detail, {
    enabled: isGuid(subscriptionId),
    queryKey: keys.detail(subscriptionId, query),
    queryFn: ({ signal }) =>
      client.detail({ subscriptionId }, query, { signal }),
  });

const isGuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
