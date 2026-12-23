export const adminPaymentIntents = ["WalletTopUp", "Subscription"] as const;
export type AdminPaymentIntent = (typeof adminPaymentIntents)[number];

export const adminPaymentStatuses = [
  "PendingInitiation",
  "Initiated",
  "Succeeded",
  "Failed",
  "Cancelled",
  "Expired",
  "Underpaid",
] as const;
export type AdminPaymentStatus = (typeof adminPaymentStatuses)[number];

export type AdminPaymentsListQuery = {
  tenantId?: string;
  stakeholderId?: string;
  paymentProviderId?: string;
  currencyId?: string;
  paymentIntent?: AdminPaymentIntent;
  paymentStatus?: AdminPaymentStatus;
  paymentMethodType?: string;
  createdFromUtc?: string;
  createdToUtc?: string;
  search?: string;
  limit?: number;
};

export type AdminPaymentsListRequest = AdminPaymentsListQuery & {
  cursor?: string;
};

export type AdminPaymentSummaryResponse = {
  transactionId: string;
  merchantReference: string;
  providerReference: string | null;
  tenantId: string;
  stakeholderId: string;
  stakeholderDisplayName: string | null;
  paymentProviderId: string;
  paymentProviderName: string;
  paymentProviderKey: string;
  amount: number | string;
  currencyId: string;
  currencyCode: string;
  paymentIntent: AdminPaymentIntent | string;
  paymentMethodType: string;
  paymentStatus: AdminPaymentStatus | string;
  createdAtUtc: string;
  completedAtUtc: string | null;
  failedAtUtc: string | null;
};

export type AdminPaymentsListResponse = {
  items: AdminPaymentSummaryResponse[];
  nextCursor: string | null;
};

export type AdminPaymentDetailPath = { paymentId: string };
export type AdminPaymentDetailQuery = { webhookHistoryLimit?: number };

export type AdminPaymentWebhookResponse = {
  webhookId: string;
  webhookEventName: string;
  webhookEventId: string | null;
  webhookProcessingStatus: string;
  signatureValidationStatus: string;
  statusChangeReason: string | null;
  receivedAtUtc: string;
  processedAtUtc: string | null;
};

export type AdminPaymentDetailResponse = AdminPaymentSummaryResponse & {
  initiatedByUserId: string;
  amountPaid: number | string | null;
  updatedAtUtc: string;
  expiresAtUtc: string | null;
  lastStatusCheckAtUtc: string | null;
  statusChangeReason: string | null;
  failureReason: string | null;
  currentStatus: {
    status: string;
    reason: string | null;
    updatedAtUtc: string;
  };
  webhooks: AdminPaymentWebhookResponse[];
  reconciliation: { lastStatusCheckAtUtc: string | null };
  fulfillment: {
    type: string;
    status: string;
    referenceId: string | null;
    fulfilledAtUtc: string | null;
    reason: string | null;
  };
};

export type AdminPaymentProviderResponse = {
  id: string;
  providerName: string;
  providerKey: string;
  isActive: boolean;
};

export type SetAdminPaymentProviderActivationPath = {
  providerId: string;
};

export type SetAdminPaymentProviderActivationRequest = {
  isActive: boolean;
  reason?: string;
};

export const adminPaymentProviderReasonMaxLength = 1000;
export const adminPaymentProviderStepUpOperations = {
  setActivation: "admin.payment-providers.set-activation",
} as const;

export const adminPaymentsOperations = {
  list: { method: "GET", path: "/api/v1/admin/payments" },
  detail: {
    method: "GET",
    path: "/api/v1/admin/payments/{paymentId}",
  },
  providers: { method: "GET", path: "/api/v1/payment-providers" },
  setProviderActivation: {
    method: "PUT",
    path: "/api/v1/payment-providers/{providerId}/activation",
  },
} as const;
