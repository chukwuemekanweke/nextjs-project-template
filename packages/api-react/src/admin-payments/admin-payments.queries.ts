import {
  adminPaymentsOperations,
  type AdminPaymentDetailQuery,
  type AdminPaymentsClient,
  type AdminPaymentsListQuery,
} from "@template/api-client/admin-payments";
import { getInfiniteQueryOptions } from "../query-client/get-infinite-query-options";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminPaymentsKeys } from "./admin-payments.keys";

export const adminPaymentsListQueryOptions = (
  client: AdminPaymentsClient,
  query: AdminPaymentsListQuery,
) =>
  getInfiniteQueryOptions(adminPaymentsOperations.list, {
    initialPageParam: undefined as string | undefined,
    queryKey: adminPaymentsKeys.list(query),
    queryFn: ({ pageParam, signal }) =>
      client.list({ ...query, cursor: pageParam }, { signal }),
    getNextPageParam: (lastPage) => lastPage.nextCursor ?? undefined,
  });

export const adminPaymentDetailQueryOptions = (
  client: AdminPaymentsClient,
  paymentId: string,
  query: AdminPaymentDetailQuery = {},
) =>
  getQueryOptions(adminPaymentsOperations.detail, {
    enabled: isUuid(paymentId),
    queryKey: adminPaymentsKeys.detail(paymentId, query),
    queryFn: ({ signal }) => client.detail({ paymentId }, query, { signal }),
  });

export const adminPaymentProvidersQueryOptions = (
  client: AdminPaymentsClient,
) =>
  getQueryOptions(adminPaymentsOperations.providers, {
    queryKey: adminPaymentsKeys.providers(),
    queryFn: ({ signal }) => client.providers({ signal }),
  });

export const isUuid = (value: string) =>
  /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(
    value,
  );
