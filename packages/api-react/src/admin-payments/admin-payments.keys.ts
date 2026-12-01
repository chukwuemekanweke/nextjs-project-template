import type {
  AdminPaymentDetailQuery,
  AdminPaymentsListQuery,
} from "@template/api-client/admin-payments";

export const adminPaymentsKeys = {
  all: ["admin-payments"] as const,
  list: (query: AdminPaymentsListQuery) =>
    [...adminPaymentsKeys.all, "list", query] as const,
  detail: (paymentId: string, query: AdminPaymentDetailQuery) =>
    [...adminPaymentsKeys.all, "detail", paymentId, query] as const,
  providers: () => [...adminPaymentsKeys.all, "providers"] as const,
};
