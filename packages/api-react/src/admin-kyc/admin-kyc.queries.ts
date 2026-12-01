import type {
  AdminKycClient,
  AdminKycListQuery,
  AdminKycSummaryQuery,
} from "@template/api-client/admin-kyc";
import { adminKycOperations } from "@template/api-client/admin-kyc";
import { getQueryOptions } from "../query-client/get-query-options";
import { adminKycKeys } from "./admin-kyc.keys";
export const adminKycListQueryOptions = (
  client: AdminKycClient,
  query: AdminKycListQuery,
) =>
  getQueryOptions(adminKycOperations.list, {
    queryKey: adminKycKeys.list(query),
    queryFn: ({ signal }) => client.list(query, { signal }),
  });
export const adminKycSummaryQueryOptions = (
  client: AdminKycClient,
  query: AdminKycSummaryQuery,
) =>
  getQueryOptions(adminKycOperations.summary, {
    queryKey: adminKycKeys.summary(query),
    queryFn: ({ signal }) => client.summary(query, { signal }),
  });
export const adminKycDetailQueryOptions = (
  client: AdminKycClient,
  id: string,
) =>
  getQueryOptions(adminKycOperations.detail, {
    queryKey: adminKycKeys.detail(id),
    queryFn: ({ signal }) => client.detail({ verificationId: id }, { signal }),
  });
