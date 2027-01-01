"use client";

import Link from "next/link";
import type { ReactNode } from "react";
import { BillingDocument } from "@template/dashboard-ui/documents";
import {
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  KeyValueList,
  PrinterIcon,
} from "@template/ui-core";
import { AdminDetailHeader, AdminReference } from "@/components/admin-patterns";
import {
  ScopedIntegrationIndicator,
  ScopedSampleDisclosure,
} from "@/components/integration-status";
import type { AdminDetailState } from "../admin-billing-shared/billing-model";
import {
  BillingDetailFallback,
  BillingStatusBadge,
  NotAvailable,
} from "../admin-billing-shared/billing-sections";
import {
  RECEIPT_PAYMENT_STATUS,
  receiptDocumentContent,
  receiptSourceLabel,
  type AdminReceiptDetail,
} from "./receipts-model";

/**
 * Receipt (reference `PrintReceipt`): header with print, the receipt sheet
 * and its related records. The receipt is its own record, rendered only
 * from the receipt read. In print only the sheet remains, including its
 * watermark when one is given (sample previews only).
 */
export function InvoiceReceiptScreen({
  brandName,
  fallbackLabel = "Receipt",
  invoiceHref,
  invoiceLabel = "Invoice",
  linkNotice,
  pdfAction,
  onRetry,
  paymentHref,
  state,
  subscriptionHref,
  watermark,
}: Readonly<{
  brandName: string;
  /** Names what failed in a non-ready state ("Invoice" or "Receipt"). */
  fallbackLabel?: string;
  /** The invoice page this receipt was opened from. */
  invoiceHref?: string;
  /** Back link text, for example the invoice number. */
  invoiceLabel?: string;
  /** Shown when the receipt does not (yet) reference its invoice. */
  linkNotice?: string;
  pdfAction?: React.ReactNode;
  onRetry?: () => void;
  paymentHref?: (paymentId: string) => string;
  state: AdminDetailState<AdminReceiptDetail>;
  subscriptionHref?: (subscriptionId: string) => string;
  watermark?: string;
}>) {
  if (state.state !== "ready") {
    const back = invoiceHref ? (
      <Link href={invoiceHref}>{invoiceLabel}</Link>
    ) : null;
    return (
      <BillingDetailFallback
        backLink={
          state.state === "unavailable" && onRetry ? (
            <div className="flex flex-wrap items-center justify-center gap-3">
              <Button
                onClick={onRetry}
                size="sm"
                type="button"
                variant="secondary"
              >
                Check again
              </Button>
              {back}
            </div>
          ) : (
            back
          )
        }
        onRetry={onRetry}
        resourceLabel={fallbackLabel}
        state={state}
      />
    );
  }
  const receipt = state.record;
  const subscription = receipt.subscription;
  return (
    <section className="grid gap-5 md:gap-6">
      <div className="print:hidden">
        <AdminDetailHeader
          actions={
            <>
              {" "}
              {pdfAction}
              <Button
                leadingIcon={<PrinterIcon />}
                onClick={() => window.print()}
                size="sm"
                type="button"
                variant="secondary"
              >
                Print
              </Button>
            </>
          }
          back={
            invoiceHref ? { href: invoiceHref, label: invoiceLabel } : undefined
          }
          badges={
            <>
              <ScopedIntegrationIndicator />
              <BillingStatusBadge status={RECEIPT_PAYMENT_STATUS} />
            </>
          }
          meta={[
            receipt.recipient.name,
            receiptSourceLabel(receipt.source),
            subscription?.planLabel,
          ]
            .filter(Boolean)
            .join(" · ")}
          monoTitle
          title={receipt.receiptNumber}
        />
        <ScopedSampleDisclosure className="mt-4" />
        {linkNotice ? (
          <p
            className="text-small text-fg-muted mt-4"
            data-receipt-link-notice=""
          >
            {linkNotice}
          </p>
        ) : null}
      </div>
      <BillingDocument
        brandName={brandName}
        watermark={watermark}
        {...receiptDocumentContent(receipt)}
      />
      <Card className="print:hidden">
        <CardHeader>
          <CardTitle as="h2">Related records</CardTitle>
        </CardHeader>
        <CardContent>
          <KeyValueList
            className="grid-cols-[auto_1fr] gap-x-4 gap-y-3 md:grid-cols-[auto_1fr] [&>dd]:mb-0 [&>dd]:text-right"
            items={[
              {
                label: "Payment",
                value: linked(
                  <span className="font-mono text-[13px]">
                    {receipt.payment.merchantReference}
                  </span>,
                  receipt.payment.paymentTransactionId,
                  paymentHref,
                ),
              },
              {
                label: "Invoice",
                value: receipt.invoice ? (
                  invoiceHref ? (
                    <Link
                      className="text-brand-ink font-mono text-[13px] hover:underline focus-visible:underline"
                      href={invoiceHref}
                    >
                      {receipt.invoice.number}
                    </Link>
                  ) : (
                    <span className="font-mono text-[13px]">
                      {receipt.invoice.number}
                    </span>
                  )
                ) : (
                  <NotAvailable label="No invoice reference" />
                ),
              },
              {
                label: "Subscription",
                value: subscription ? (
                  linked(
                    subscription.planLabel ?? (
                      <AdminReference value={subscription.subscriptionId} />
                    ),
                    subscription.subscriptionId,
                    subscriptionHref,
                  )
                ) : (
                  <NotAvailable label="No subscription" />
                ),
              },
              ...(receipt.walletTransactionId
                ? [
                    {
                      label: "Wallet transaction",
                      value: (
                        <AdminReference value={receipt.walletTransactionId} />
                      ),
                    },
                  ]
                : []),
            ]}
          />
        </CardContent>
      </Card>
    </section>
  );
}

function linked(
  label: ReactNode,
  recordId: string,
  href?: (recordId: string) => string,
): ReactNode {
  if (!href) return label;
  return (
    <Link
      className="text-brand-ink hover:underline focus-visible:underline"
      href={href(recordId)}
    >
      {label}
    </Link>
  );
}
