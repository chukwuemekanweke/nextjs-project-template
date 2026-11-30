"use client";

import type {
  BillingAccountOwnerType,
  GetSubscriptionPurchaseStatusQueryResponse,
} from "@template/api-client/subscriptions";
import {
  useSubscriptionPlans,
  useSubscriptionPurchaseStatus,
} from "@template/api-react/subscriptions";
import { ArrowRightIcon, formatMinorUnits } from "@template/ui-core";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useEffect, type ReactNode } from "react";
import { billingRoutes, resolveBillingOwnerType } from "@/config/billing";
import {
  billingIntervalLabel,
  definitivePurchaseStatusError,
  describePurchaseStatus,
  paymentMethodLabel,
} from "@/lib/billing-display";
import {
  browserCheckoutAttemptStore,
  type CheckoutAttempt,
} from "@/lib/checkout-attempt";
import {
  canonicalPaymentReturnRoute,
  isAwaitingBackend,
  resolvePaymentReturnPurchase,
  type PaymentReturnPurchaseParameter,
  resolvePaymentReturnView,
  type PaymentReturnView,
  type ProviderReturnHint,
} from "@/lib/payment-return";
import { useRememberedCheckoutAttempt } from "@/lib/use-checkout-attempt";
import { largePrimaryButtonClass, textLinkClass } from "../billing-ui";
import {
  PaymentResultCard,
  PaymentResultSummary,
  type PaymentResultIconKind,
} from "./payment-result";

/**
 * Landing view for provider returns. A validated URL purchase id is primary;
 * the remembered checkout is fallback navigation/presentation context only.
 * The outcome comes only from backend purchase status. Nothing here can start
 * a purchase.
 */
export function PaymentReturn({
  hint,
  purchase,
  supportEmail,
}: Readonly<{
  hint: ProviderReturnHint;
  purchase: PaymentReturnPurchaseParameter;
  supportEmail: string;
}>) {
  const ownerType = resolveBillingOwnerType();
  const attempt = useRememberedCheckoutAttempt();
  const resolution = resolvePaymentReturnPurchase(purchase, attempt, ownerType);

  if (resolution.kind === "loading") return <CheckingPayment />;
  if (resolution.kind === "invalid") return <InvalidCheckout />;
  if (resolution.kind === "missing") {
    return <MissingCheckout planId={resolution.planId} />;
  }
  return (
    <VerifiedPaymentReturn
      attempt={resolution.attempt}
      hint={hint}
      ownerType={ownerType}
      purchaseId={resolution.purchaseId}
      purchaseIdInUrl={resolution.source === "url"}
      supportEmail={supportEmail}
    />
  );
}

function VerifiedPaymentReturn({
  attempt,
  hint,
  ownerType,
  purchaseId,
  purchaseIdInUrl,
  supportEmail,
}: Readonly<{
  attempt?: CheckoutAttempt;
  hint: ProviderReturnHint;
  ownerType: BillingAccountOwnerType;
  purchaseId: string;
  purchaseIdInUrl: boolean;
  supportEmail: string;
}>) {
  const router = useRouter();
  const status = useSubscriptionPurchaseStatus(purchaseId, ownerType);
  const plans = useSubscriptionPlans();
  const plan = attempt
    ? plans.data?.find((candidate) => candidate.id === attempt.planId)
    : undefined;
  const accessError = definitivePurchaseStatusError(status.error);
  const usableData = accessError ? undefined : status.data;
  const view = usableData
    ? resolvePaymentReturnView(usableData, hint)
    : undefined;
  const settled = usableData?.isTerminal === true;
  const canonicalRoute = view
    ? canonicalPaymentReturnRoute(view, hint, purchaseId, purchaseIdInUrl)
    : undefined;

  // A final outcome ends the attempt, so the next checkout gets a new key.
  useEffect(() => {
    if (settled) browserCheckoutAttemptStore().markSettled(purchaseId);
  }, [purchaseId, settled]);

  // A 404 can forget only a matching remembered purchase; an unrelated URL
  // purchase never alters the browser's current checkout attempt.
  const missing = accessError === 404;
  const inaccessible = accessError === 401 || accessError === 403;
  useEffect(() => {
    if (missing) browserCheckoutAttemptStore().forgetPurchase(purchaseId);
  }, [missing, purchaseId]);

  // Keep the URL in line with the confirmed outcome (for example a cancel
  // redirect for a purchase the backend reports as paid and active).
  useEffect(() => {
    if (canonicalRoute) router.replace(canonicalRoute);
  }, [canonicalRoute, router]);

  if (!usableData || !view) {
    if (status.isPending) return <CheckingPayment />;
    return (
      <PaymentResultCard
        actions={
          <>
            {missing || inaccessible ? null : (
              <button
                className={largePrimaryButtonClass}
                disabled={status.isFetching}
                onClick={() => void status.refetch()}
                type="button"
              >
                {status.isFetching ? "Checking…" : "Try again"}
              </button>
            )}
            <Link className={textLinkClass} href={billingRoutes.overview}>
              Go to billing
            </Link>
          </>
        }
        description={
          missing
            ? "We could not find this checkout for your account. Your billing page shows your subscription and payment history."
            : inaccessible
              ? "We could not access this checkout for your account. Sign in again if your session ended, or check Billing for your payment history."
              : "We could not reach our billing service just now. This does not affect your payment."
        }
        icon="attention"
        title={
          missing
            ? "We couldn't find this checkout"
            : inaccessible
              ? "We couldn't access this checkout"
              : "We couldn't check your payment"
        }
      />
    );
  }

  const polling =
    usableData.shouldContinuePolling &&
    !status.pollingExhausted &&
    !status.isError;
  const content = describeView(view, usableData, {
    retryHref: attempt
      ? billingRoutes.checkoutForPlan(attempt.planId, attempt.billingInterval)
      : billingRoutes.checkout,
    specificRetry: attempt !== undefined,
    supportEmail,
  });
  const needsManualCheck = isAwaitingBackend(view) && !polling;

  return (
    <PaymentResultCard
      actions={
        <>
          {content.primary}
          {needsManualCheck ? (
            <button
              className={
                content.primary ? textLinkClass : largePrimaryButtonClass
              }
              disabled={status.isFetching}
              onClick={() => void status.refetch()}
              type="button"
            >
              {status.isFetching ? "Checking…" : "Check again"}
            </button>
          ) : null}
          {content.secondary}
          <Link
            className={textLinkClass}
            href={billingRoutes.purchase(purchaseId)}
          >
            View payment details
          </Link>
        </>
      }
      busy={polling}
      description={
        <>
          {content.description}
          {needsManualCheck && usableData.shouldContinuePolling ? (
            <>
              {" "}
              This is taking longer than usual. It does not mean your payment
              failed.
            </>
          ) : null}
          {status.isError ? (
            <>
              {" "}
              We could not refresh the status just now; the last confirmed state
              is shown.
            </>
          ) : null}
        </>
      }
      footer={content.footer}
      icon={content.icon}
      title={content.title}
    >
      <PaymentResultSummary
        amount={formatMinorUnits(usableData.amount, usableData.currencyCode)}
        amountLabel={content.paid ? "Amount paid" : "Amount"}
        planDetail={
          plan && attempt?.billingInterval
            ? billingIntervalLabel(attempt.billingInterval)
            : undefined
        }
        planName={plan?.name}
        paymentMethod={paymentMethodLabel(usableData.paymentMethodType)}
        provider={usableData.paymentProviderName}
        reference={usableData.merchantReference}
        status={describePurchaseStatus(usableData.status).title}
      />
    </PaymentResultCard>
  );
}

type ViewContent = Readonly<{
  description: ReactNode;
  footer?: boolean;
  icon: PaymentResultIconKind;
  paid?: boolean;
  primary?: ReactNode;
  secondary?: ReactNode;
  title: string;
}>;

function describeView(
  view: PaymentReturnView,
  data: GetSubscriptionPurchaseStatusQueryResponse,
  {
    retryHref,
    specificRetry,
    supportEmail,
  }: Readonly<{
    retryHref: string;
    specificRetry: boolean;
    supportEmail: string;
  }>,
): ViewContent {
  const billingLink = (
    <Link className={textLinkClass} href={billingRoutes.overview}>
      Go to billing
    </Link>
  );
  const dashboardLink = (
    <Link className={textLinkClass} href={billingRoutes.dashboard}>
      Go to dashboard
    </Link>
  );
  const returnToCheckout = (
    <Link className={largePrimaryButtonClass} href={retryHref}>
      Return to checkout
    </Link>
  );
  const supportContact = (
    <>
      Contact{" "}
      <a
        className="text-brand-ink font-medium underline"
        href={`mailto:${supportEmail}`}
      >
        {supportEmail}
      </a>{" "}
      with reference{" "}
      <span className="text-fg font-mono">{data.merchantReference}</span>.
    </>
  );
  const backendCopy = describePurchaseStatus(data.status);

  switch (view) {
    case "active":
    case "scheduled":
      return {
        description:
          view === "active"
            ? "Your payment has been received and your subscription is now active."
            : "Your payment has been received and your subscription is scheduled to start at a later date.",
        footer: true,
        icon: "success",
        paid: true,
        primary: (
          <Link
            className={largePrimaryButtonClass}
            href={billingRoutes.overview}
          >
            Continue to billing
            <ArrowRightIcon />
          </Link>
        ),
        secondary: dashboardLink,
        title: "Payment successful",
      };
    case "activating":
      return {
        description:
          "Your payment has been received. We're activating your subscription, which usually takes a few moments. This page updates automatically.",
        icon: "pending",
        paid: true,
        secondary: billingLink,
        title: "Activating your subscription",
      };
    case "pending":
      return {
        description: `We're waiting for ${data.paymentProviderName} to confirm your payment. This page updates automatically.`,
        icon: "pending",
        secondary: billingLink,
        title: "Confirming your payment",
      };
    case "not-completed":
      return {
        description: specificRetry
          ? `We haven't received a payment for this checkout yet. If you left ${data.paymentProviderName} before paying, return to checkout to continue. If you did pay, this page updates once the payment is confirmed.`
          : `We haven't received a payment for this checkout yet. If you paid through ${data.paymentProviderName}, keep checking this purchase while the backend confirms the outcome.`,
        icon: "pending",
        primary: specificRetry ? returnToCheckout : undefined,
        secondary: specificRetry ? dashboardLink : billingLink,
        title: "Payment not completed",
      };
    case "cancelled":
      return {
        description:
          "No payment was completed, and your subscription was not activated. You can return to checkout and try again when you're ready.",
        icon: "cancelled",
        primary: returnToCheckout,
        secondary: dashboardLink,
        title: "Payment cancelled",
      };
    case "failed":
    case "expired":
      return {
        description: backendCopy.description,
        icon: "cancelled",
        primary: returnToCheckout,
        secondary: billingLink,
        title: backendCopy.title,
      };
    case "underpaid":
    case "blocked":
      return {
        description: (
          <>
            {backendCopy.description} {supportContact}
          </>
        ),
        icon: "attention",
        paid: view === "blocked",
        primary: (
          <Link
            className={largePrimaryButtonClass}
            href={billingRoutes.overview}
          >
            Go to billing
          </Link>
        ),
        title: backendCopy.title,
      };
    case "subscription-ended":
      return {
        description: backendCopy.description,
        icon: "cancelled",
        primary: (
          <Link
            className={largePrimaryButtonClass}
            href={billingRoutes.overview}
          >
            Go to billing
          </Link>
        ),
        secondary: dashboardLink,
        title: backendCopy.title,
      };
    case "unknown":
      return {
        description: backendCopy.description,
        icon: "pending",
        secondary: billingLink,
        title: backendCopy.title,
      };
  }
}

function CheckingPayment() {
  return (
    <PaymentResultCard
      actions={null}
      busy
      description="We're checking your payment with our billing service."
      icon="pending"
      title="Confirming your payment"
    />
  );
}

function MissingCheckout({ planId }: Readonly<{ planId: string | undefined }>) {
  return (
    <PaymentResultCard
      actions={
        <>
          <Link
            className={largePrimaryButtonClass}
            href={billingRoutes.overview}
          >
            Go to billing
          </Link>
          <Link
            className={textLinkClass}
            href={
              planId
                ? billingRoutes.checkoutForPlan(planId)
                : billingRoutes.checkout
            }
          >
            Return to checkout
          </Link>
        </>
      }
      description="We couldn't find a recent checkout in this browser, so we can't confirm a payment here. Your billing page shows your current subscription and payment history, including any payment confirmed since."
      icon="attention"
      title="We couldn't find your checkout"
    />
  );
}

function InvalidCheckout() {
  return (
    <PaymentResultCard
      actions={
        <>
          <Link
            className={largePrimaryButtonClass}
            href={billingRoutes.overview}
          >
            Go to billing
          </Link>
          <Link className={textLinkClass} href={billingRoutes.checkout}>
            Return to checkout
          </Link>
        </>
      }
      description="This payment return link does not contain one clear, valid purchase identifier. Check your billing page or return to checkout safely."
      icon="attention"
      title="This checkout link is invalid"
    />
  );
}
