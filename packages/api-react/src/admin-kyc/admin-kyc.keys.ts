import type {
  AdminKycListQuery,
  AdminKycSummaryQuery,
} from "@template/api-client/admin-kyc";
export const adminKycKeys = {
  all: ["admin-kyc"] as const,
  list: (query: AdminKycListQuery) =>
    [...adminKycKeys.all, "list", query] as const,
  summary: (query: AdminKycSummaryQuery) =>
    [...adminKycKeys.all, "summary", query] as const,
  detail: (id: string) => [...adminKycKeys.all, "detail", id] as const,
};
