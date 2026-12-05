"use client";

import {
  ScopedIntegrationIndicator,
  ScopedSampleDisclosure,
} from "@/components/integration-status";
import Link from "next/link";
import { useId, useState, type ReactNode } from "react";
import {
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  DataTable,
  KeyValueList,
  formatMinorUnits,
} from "@template/ui-core";
import {
  AdminDetailHeader,
  AdminKpiCard,
  AdminKpiGrid,
  AdminReference,
  AdminStepUpDialog,
  compactMoneyMetric,
  describeAdminActionFailure,
  withMetricContext,
  type AdminMetric,
  type StepUpSubmission,
} from "@/components/admin-patterns";
import {
  formatUtcDate,
  formatUtcDateRange,
  humanizeStatus,
  type AdminDetailState,
} from "../admin-billing-shared/billing-model";
import {
  BillingDetailFallback,
  BillingStatusBadge,
  BillingTimeline,
  IntentButton,
  NotAvailable,
  UnavailableActionHint,
} from "../admin-billing-shared/billing-sections";
import {
  SUBSCRIPTION_REASON_MAX_LENGTH,
  allocationSourceLabel,
  autoRenewLabel,
  availableSubscriptionActions,
  describeSubscriptionStatus,
  ownerTypeLabel,
  subscriptionActionCopy,
  subscriptionSourceLabel,
  type AdminSubscriptionDetail,
  type SubscriptionAction,
} from "./subscriptions-model";
import { describePaymentStatus } from "../admin-payments/payments-model";

/*
 * Subscription detail (reference `AdminSubscriptionDetail*`). Each action
 * opens its own step-up confirmation (fresh authenticator code plus an
 * audit reason); confirming calls `onAction` once. The screen never shows
 * that a cancellation or retry happened: the page re-reads the subscription
 * after the backend responds, and a failure stays in the confirmation.
 * Without `onAction` the actions are disabled with a reason. Payment rows
 * link to the payment transaction, not to invoices (FE-UI-018).
 */

export type SubscriptionActionHandler = (
  action: SubscriptionAction,
  stepUp: StepUpSubmission,
) => Promise<void>;

const NOT_REPORTED: AdminMetric = {
  reason: "Not available yet.",
  state: "unavailable",
};

export function SubscriptionDetailScreen({
  backHref,
  busyAction,
  notice,
  onAction,
  onRetry,
  ownerHref,
  state,
}: Readonly<{
  backHref?: string;
  /** Feedback from the caller (for example a requested retry). */
  notice?: ReactNode;
  /** Action the caller is processing; its button shows a busy state. */
  busyAction?: SubscriptionAction;
  /** Resolves once the backend accepted the action; rejects with its error. */
  onAction?: SubscriptionActionHandler;
  onRetry?: () => void;
  ownerHref?: (ownerId: string) => string;
  state: AdminDetailState<AdminSubscriptionDetail>;
}>) {
  const id = useId();
  const hintId = `${id}-actions-hint`;
  const [confirming, setConfirming] = useState<SubscriptionAction | null>(null);
  const [pending, setPending] = useState(false);
  const [actionError, setActionError] = useState<string | null>(null);

  if (state.state !== "ready") {
    return (
      <BillingDetailFallback
        backLink={
          backHref ? <Link href={backHref}>All subscriptions</Link> : null
        }
        onRetry={onRetry}
        resourceLabel="Subscription"
        state={state}
      />
    );
  }

  const subscription = state.record;
  const actions = availableSubscriptionActions(subscription);
  const owner = subscription.ownerDisplayName;
  const confirmCopy = confirming
    ? subscriptionActionCopy(confirming, subscription)
    : null;

  async function confirm(stepUp: StepUpSubmission) {
    if (!confirming || !onAction || pending) return;
    setPending(true);
    setActionError(null);
    try {
      await onAction(confirming, stepUp);
      setConfirming(null);
    } catch (error) {
      setActionError(describeAdminActionFailure(error).message);
    } finally {
      setPending(false);
    }
  }

  return (
    <section
      className="grid gap-5 md:gap-6"
      data-lifecycle-status={subscription.lifecycleStatus}
    >
      <AdminDetailHeader
        actions={
          actions.length > 0 ? (
            <>
              {actions.map((action) => {
                const copy = subscriptionActionCopy(action, subscription);
                return (
                  <IntentButton
                    busy={
                      busyAction === action ||
                      (pending && confirming === action)
                    }
                    hintId={onAction ? undefined : hintId}
                    intent={action}
                    key={action}
                    onAction={
                      onAction && !busyAction
                        ? () => {
                            setActionError(null);
                            setConfirming(action);
                          }
                        : undefined
                    }
                    variant={
                      copy.variant === "danger" ? "dangerOutline" : copy.variant
                    }
                  >
                    {copy.label}
                  </IntentButton>
                );
              })}
            </>
          ) : null
        }
        back={backHref ? { href: backHref, label: "Subscriptions" } : undefined}
        badges={
          <>
            <ScopedIntegrationIndicator />
            <BillingStatusBadge
              status={describeSubscriptionStatus(subscription)}
            />
          </>
        }
        meta={[
          `${ownerTypeLabel(subscription.ownerType)} billing account`,
          subscription.tenantName ? `Tenant: ${subscription.tenantName}` : null,
        ]
          .filter(Boolean)
          .join(" · ")}
        title={
          owner ? `${subscription.planName} · ${owner}` : subscription.planName
        }
      />
      {actions.length > 0 && !onAction ? (
        <UnavailableActionHint id={hintId} />
      ) : null}
      <ScopedSampleDisclosure />
      {notice}
      <AdminKpiGrid>
        <AdminKpiCard
          label="Recurring amount"
          metric={
            subscription.planPrice !== null && subscription.currencyCode
              ? kpiMoney(
                  subscription.planPrice,
                  subscription.currencyCode,
                  subscription.billingInterval
                    ? `per ${intervalNoun(subscription.billingInterval)}`
                    : undefined,
                )
              : NOT_REPORTED
          }
        />
        <AdminKpiCard
          label="Current period"
          metric={periodMetric(
            subscription.currentPeriodStartUtc,
            subscription.currentPeriodEndUtc,
          )}
        />
        <AdminKpiCard
          label="Next billing"
          metric={
            formatUtcDate(subscription.nextBillingAtUtc)
              ? {
                  context:
                    subscription.autoRenew === null
                      ? undefined
                      : `Auto-renew ${autoRenewLabel(subscription.autoRenew)?.toLowerCase()}`,
                  state: "ready",
                  value: formatUtcDate(subscription.nextBillingAtUtc) ?? "",
                }
              : {
                  reason: "No next billing date reported.",
                  state: "unavailable",
                }
          }
        />
        <AdminKpiCard
          label="Lifetime paid"
          metric={
            subscription.lifetimePaid
              ? kpiMoney(
                  subscription.lifetimePaid.amount,
                  subscription.lifetimePaid.currencyCode,
                  `${subscription.lifetimePaid.paymentCount} ${
                    subscription.lifetimePaid.paymentCount === 1
                      ? "payment"
                      : "payments"
                  }`,
                )
              : NOT_REPORTED
          }
        />
      </AdminKpiGrid>
      <div className="grid items-start gap-5 md:gap-6 xl:grid-cols-2">
        <Card>
          <CardHeader>
            <CardTitle as="h2">Details</CardTitle>
          </CardHeader>
          <CardContent>
            <KeyValueList
              items={[
                {
                  label: "Owner",
                  value: owner ? (
                    ownerHref && subscription.ownerId ? (
                      <Link
                        className="text-brand-ink hover:underline"
                        href={ownerHref(subscription.ownerId)}
                      >
                        {owner}
                      </Link>
                    ) : (
                      owner
                    )
                  ) : (
                    <NotAvailable />
                  ),
                },
                {
                  label: "Owner type",
                  value: ownerTypeLabel(subscription.ownerType),
                },
                {
                  label: "Billing account",
                  value: (
                    <AdminReference value={subscription.billingAccountId} />
                  ),
                },
                {
                  label: "Tenant",
                  value: subscription.tenantName ?? <NotAvailable />,
                },
                {
                  label: "Plan",
                  value: `${subscription.planName} (${subscription.planCode})`,
                },
                {
                  label: "Interval",
                  value: subscription.billingInterval ?? <NotAvailable />,
                },
                {
                  label: "Source",
                  value: subscriptionSourceLabel(subscription.source) ?? (
                    <NotAvailable />
                  ),
                },
                {
                  label: "Cancel at period end",
                  value: subscription.cancelAtPeriodEnd ? "Yes" : "No",
                },
                {
                  label: "Saved payment method",
                  value: subscription.savedPaymentMethod ?? <NotAvailable />,
                },
                {
                  label: "Started",
                  value: formatUtcDate(subscription.startedAtUtc) ?? (
                    <NotAvailable />
                  ),
                },
                ...(subscription.fulfillmentStatus
                  ? [
                      {
                        label: "Fulfillment",
                        value: subscription.fulfillmentBlockedReason
                          ? `${subscription.fulfillmentStatus} · ${subscription.fulfillmentBlockedReason}`
                          : subscription.fulfillmentStatus,
                      },
                    ]
                  : []),
                ...(subscription.cancellation
                  ? [
                      {
                        label: "Cancellation requested",
                        value: formatUtcDate(
                          subscription.cancellation.requestedAtUtc,
                        ) ?? <NotAvailable />,
                      },
                      {
                        label: "Cancellation reason",
                        value: subscription.cancellation.reason ?? (
                          <NotAvailable />
                        ),
                      },
                      {
                        label: "Ended",
                        value: formatUtcDate(
                          subscription.cancellation.endedAtUtc ??
                            subscription.cancellation.cancelledAtUtc,
                        ) ?? <NotAvailable />,
                      },
                    ]
                  : []),
              ]}
            />
          </CardContent>
        </Card>
        <Card>
          <CardHeader>
            <CardTitle as="h2">Status history</CardTitle>
          </CardHeader>
          <CardContent>
            {subscription.statusHistory ? (
              <BillingTimeline
                events={subscription.statusHistory}
                formatAt={formatUtcDate}
                label="Subscription status history"
              />
            ) : (
              <p className="text-small text-fg-muted">
                Status history is not available for this subscription.
              </p>
            )}
          </CardContent>
        </Card>
      </div>
      <Card>
        <CardHeader>
          <CardTitle as="h2">Renewals &amp; payments</CardTitle>
        </CardHeader>
        {subscription.payments ? (
          <DataTable
            caption="Renewals and payments"
            columns={[
              {
                cell: (payment) => {
                  const text = formatUtcDate(payment.createdAtUtc);
                  return text ? (
                    <time dateTime={payment.createdAtUtc}>{text}</time>
                  ) : (
                    <NotAvailable />
                  );
                },
                header: "Date",
              },
              { cell: (payment) => payment.kind, header: "Type" },
              {
                cell: (payment) =>
                  payment.href ? (
                    <Link
                      className="text-brand-ink font-mono break-all hover:underline focus-visible:underline"
                      href={payment.href}
                    >
                      {payment.merchantReference}
                      <span className="sr-only"> — view payment</span>
                    </Link>
                  ) : (
                    <span className="font-mono break-all">
                      {payment.merchantReference}
                    </span>
                  ),
                header: "Reference",
              },
              {
                cell: (payment) => (
                  <BillingStatusBadge
                    status={describePaymentStatus(payment.paymentStatus)}
                  />
                ),
                header: "Status",
              },
              {
                align: "right",
                cell: (payment) => (
                  <span className="text-fg font-semibold whitespace-nowrap">
                    {formatMinorUnits(payment.amount, payment.currencyCode)}
                  </span>
                ),
                header: "Amount",
              },
            ]}
            emptyMessage="No payments are linked to this subscription."
            keyField={(payment) => payment.id}
            mobileLayout="stack"
            rows={subscription.payments}
            variant="embedded"
          />
        ) : (
          <CardContent>
            <p className="text-small text-fg-muted">
              Payment history is not available for this subscription.
            </p>
          </CardContent>
        )}
      </Card>
      {subscription.renewals && subscription.renewals.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Renewal attempts</CardTitle>
          </CardHeader>
          <DataTable
            caption="Renewal attempts"
            columns={[
              {
                cell: (renewal) =>
                  formatUtcDateRange(
                    renewal.targetPeriodStartUtc,
                    renewal.targetPeriodEndUtc,
                  ) ?? <NotAvailable />,
                header: "Period",
              },
              {
                cell: (renewal) => humanizeStatus(renewal.status),
                header: "Status",
              },
              {
                align: "right",
                cell: (renewal) => renewal.attempts,
                header: "Attempts",
              },
              {
                cell: (renewal) =>
                  formatUtcDate(renewal.nextRetryAtUtc) ?? <NotAvailable />,
                header: "Next retry",
              },
              {
                align: "right",
                cell: (renewal) =>
                  renewal.currencyCode ? (
                    <span className="whitespace-nowrap">
                      {formatMinorUnits(
                        renewal.expectedPrice,
                        renewal.currencyCode,
                      )}
                    </span>
                  ) : (
                    <NotAvailable />
                  ),
                header: "Expected price",
              },
            ]}
            keyField={(renewal) => renewal.id}
            mobileLayout="stack"
            rows={subscription.renewals}
            variant="embedded"
          />
        </Card>
      ) : null}
      {subscription.allocations && subscription.allocations.length > 0 ? (
        <Card>
          <CardHeader>
            <CardTitle as="h2">Allocations</CardTitle>
          </CardHeader>
          <DataTable
            caption="Allocations"
            columns={[
              {
                cell: (allocation) =>
                  formatUtcDate(allocation.createdAtUtc) ?? <NotAvailable />,
                header: "Allocated",
              },
              {
                cell: (allocation) => allocationSourceLabel(allocation.source),
                header: "Source",
              },
              {
                cell: (allocation) =>
                  `${allocation.planCode} · ${allocation.billingInterval}`,
                header: "Plan",
              },
              {
                cell: (allocation) =>
                  formatUtcDateRange(
                    allocation.startAtUtc,
                    allocation.endAtUtc,
                  ) ?? <NotAvailable />,
                header: "Entitlement",
              },
              {
                cell: (allocation) => (
                  <span className="break-words">{allocation.reason}</span>
                ),
                header: "Reason",
              },
            ]}
            keyField={(allocation) => allocation.id}
            mobileLayout="stack"
            rows={subscription.allocations}
            variant="embedded"
          />
        </Card>
      ) : null}
      {subscription.historyLimitReached ? (
        <p className="text-small text-fg-muted">
          {`History lists show the latest ${subscription.historyLimitReached} entries.`}
        </p>
      ) : null}
      {confirmCopy && confirming ? (
        <AdminStepUpDialog
          action={{
            description: confirmCopy.description,
            title: confirmCopy.title,
          }}
          confirmLabel={confirmCopy.confirmLabel}
          confirmTone={confirmCopy.tone}
          description="Changing a customer's subscription needs a fresh check."
          error={actionError}
          onCancel={() => {
            if (!pending) setConfirming(null);
          }}
          onSubmit={(stepUp) => void confirm(stepUp)}
          open
          pending={pending}
          reason={{
            hint: "Recorded in the subscription's status history and audit trail.",
            label: "Reason",
            maxLength: SUBSCRIPTION_REASON_MAX_LENGTH,
            required: confirmCopy.reasonRequired,
          }}
        />
      ) : null}
    </section>
  );
}

function intervalNoun(billingInterval: string): string {
  if (billingInterval === "Monthly") return "month";
  if (billingInterval === "Yearly") return "year";
  return billingInterval.toLowerCase();
}

/** Reference KPI amount ("₦15,000"); the exact amount stays announced. */
function kpiMoney(
  amount: number | string,
  currencyCode: string,
  context: string | undefined,
): AdminMetric {
  const minor = typeof amount === "number" ? amount : Number(amount);
  const metric: AdminMetric = Number.isSafeInteger(minor)
    ? compactMoneyMetric(minor, currencyCode)
    : { state: "ready", value: formatMinorUnits(amount, currencyCode) };
  return withMetricContext(metric, context);
}

function periodMetric(start: string | null, end: string | null): AdminMetric {
  const from = formatUtcDate(start);
  const to = formatUtcDate(end);
  if (!from || !to || !start || !end) {
    return { reason: "No current period reported.", state: "unavailable" };
  }
  // Reference: "14 Nov – 14 Dec" with the year beneath; full dates in the
  // accessible value.
  const fromYear = new Date(start).getUTCFullYear();
  const toYear = new Date(end).getUTCFullYear();
  return {
    context: `${fromYear === toYear ? toYear : `${fromYear}–${toYear}`} · UTC`,
    exactValue: `${from} – ${to}`,
    state: "ready",
    value: `${dropYear(from)} – ${dropYear(to)}`,
  };
}

function dropYear(date: string): string {
  return date.replace(/\s\d{4}$/, "");
}
