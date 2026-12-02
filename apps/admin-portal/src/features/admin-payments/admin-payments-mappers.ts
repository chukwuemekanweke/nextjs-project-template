import type {
  AdminPaymentDetailResponse,
  AdminPaymentSummaryResponse,
} from "@template/api-client/admin-payments";
import type {
  AdminPaymentDetail,
  AdminPaymentFulfillment,
  AdminPaymentRow,
} from "./payments-model";

export const mapAdminPaymentRow = (
  payment: AdminPaymentSummaryResponse,
): AdminPaymentRow => ({
  amount: payment.amount,
  completedAtUtc: payment.completedAtUtc,
  createdAtUtc: payment.createdAtUtc,
  currencyCode: payment.currencyCode,
  id: payment.transactionId,
  intent: payment.paymentIntent,
  merchantReference: payment.merchantReference,
  ownerDisplayName: payment.stakeholderDisplayName,
  ownerId: payment.stakeholderId,
  paymentStatus: payment.paymentStatus,
  providerName: payment.paymentProviderName,
  providerReference: payment.providerReference,
});

function mapFulfillment(
  value: AdminPaymentDetailResponse["fulfillment"],
): AdminPaymentFulfillment {
  switch (value.status) {
    case "Pending":
      return { status: "pending" };
    case "Fulfilled":
      return { atUtc: value.fulfilledAtUtc, status: "fulfilled" };
    case "Blocked":
      return {
        atUtc: value.fulfilledAtUtc,
        reason: value.reason,
        status: "blocked",
      };
    case "NotFulfilled":
      return { reason: value.reason, status: "notFulfilled" };
    default:
      return { status: "unknown" };
  }
}

export const mapAdminPaymentDetail = (
  payment: AdminPaymentDetailResponse,
): AdminPaymentDetail => ({
  ...mapAdminPaymentRow(payment),
  amountPaid: payment.amountPaid,
  expiresAtUtc: payment.expiresAtUtc,
  failedAtUtc: payment.failedAtUtc,
  failureReason: payment.failureReason,
  fulfillment: mapFulfillment(payment.fulfillment),
  initiatedByUserId: payment.initiatedByUserId,
  lastStatusCheckAtUtc: payment.reconciliation.lastStatusCheckAtUtc,
  paymentMethodType: payment.paymentMethodType,
  providerEvents: payment.webhooks.map((event) => ({
    atUtc: event.receivedAtUtc,
    event: event.webhookEventName,
    id: event.webhookId,
    result: [
      event.webhookProcessingStatus,
      event.signatureValidationStatus,
      event.statusChangeReason,
    ]
      .filter(Boolean)
      .join(" · "),
    source: "Webhook",
  })),
  statusHistory: null,
  statusReason: payment.currentStatus.reason ?? payment.statusChangeReason,
  tenantId: payment.tenantId,
  updatedAtUtc: payment.updatedAtUtc,
});
