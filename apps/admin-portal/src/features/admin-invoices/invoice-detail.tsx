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
  DownloadIcon,
  KeyValueList,
  MailIcon,
  PrinterIcon,
} from "@template/ui-core";
import { AdminDetailHeader, AdminReference } from "@/components/admin-patterns";
import {
  ScopedIntegrationIndicator,
  ScopedSampleDisclosure,
} from "@/components/integration-status";
import {
  formatUtcDateTime,
  type AdminDetailState,
} from "../admin-billing-shared/billing-model";
import {
  BillingDetailFallback,
  BillingStatusBadge,
  BillingTimeline,
  NotAvailable,
  UnavailableActionHint,
} from "../admin-billing-shared/billing-sections";
import {
  DRAFT_DOCUMENT_WATERMARK,
  describeCollection,
  describeInvoiceStatus,
  invoiceDocumentContent,
  invoiceMilestones,
  invoiceSourceLabel,
  invoiceTitle,
  isDraftInvoice,
  type AdminInvoiceDetail,
} from "./invoices-model";

/*
 * Invoice detail (reference `AdminInvoiceDetail*`): header, the invoice
 * document, an invoice card with related records and document milestones.
 * The document shows the persisted issuer and recipient snapshots, lines,
 * tax and totals; a draft is marked as such on screen and in print. Resend,
 * PDF download and manual issuance are disabled with their reason;
 * related-record links appear only with authoritative ids and
 * caller-supplied URL builders. In print only the document remains.
 */

export function InvoiceDetailScreen({
  backHref,
  brandName,
  customerHref,
  onRetry,
  paymentHref,
  receiptHref,
  state,
  subscriptionHref,
  watermark,
}: Readonly<{
  /** Invoices list URL. */
  backHref?: string;
  /** Product name for the document brand mark (never the legal issuer). */
  brandName: string;
  customerHref?: (customerId: string) => string;
  onRetry?: () => void;
  paymentHref?: (paymentId: string) => string;
  /** Receipt page for the invoice, used only when a receipt exists. */
  receiptHref?: (invoiceId: string) => string;
  state: AdminDetailState<AdminInvoiceDetail>;
  subscriptionHref?: (subscriptionId: string) => string;
  /** Printed marking for a sample document that is not a valid invoice. */
  watermark?: string;
}>) {
  if (state.state !== "ready") {
    return (
      <BillingDetailFallback
        backLink={backHref ? <Link href={backHref}>All invoices</Link> : null}
        onRetry={onRetry}
        resourceLabel="Invoice"
        state={state}
      />
    );
  }
  const invoice = state.record;
  const status = describeInvoiceStatus(invoice.displayStatus);
  const draft = isDraftInvoice(invoice);
  const settlement = invoice.settlement;
  const originating =
    invoice.sourcePaymentTransactionId &&
    invoice.sourcePaymentTransactionId !== settlement?.paymentTransactionId
      ? invoice.sourcePaymentTransactionId
      : null;
  const collection = invoice.collection
    ? describeCollection(invoice.collection)
    : null;
  const milestones = invoiceMilestones(invoice);
  const missingSnapshots = !invoice.issuer || !invoice.recipient;

  return (
    <section
      className="grid gap-5 md:gap-6"
      data-invoice-status={invoice.displayStatus}
    >
      <div className="print:hidden">
        <AdminDetailHeader
          actions={
            <Button
              leadingIcon={<PrinterIcon />}
              onClick={() => window.print()}
              size="sm"
              type="button"
              variant="secondary"
            >
              Print
            </Button>
          }
          back={backHref ? { href: backHref, label: "Invoices" } : undefined}
          badges={
            <>
              <ScopedIntegrationIndicator />
              <BillingStatusBadge status={status} />
            </>
          }
          meta={[invoice.customerName, invoice.planLabel]
            .filter(Boolean)
            .join(" · ")}
          title={invoiceTitle(invoice)}
        />
        <ScopedSampleDisclosure className="mt-4" />
        {missingSnapshots ? (
          <p
            className="text-small text-fg-muted mt-4"
            data-missing-snapshots=""
          >
            {draft
              ? "This draft has no issuer or recipient snapshot yet; they are recorded when the invoice is issued."
              : "The issuer or recipient snapshot was not returned for this invoice."}
          </p>
        ) : null}
      </div>
      <div className="flex flex-wrap items-start gap-5 md:gap-6">
        <div className="min-w-0 flex-[999_1_560px] print:basis-full">
          <BillingDocument
            brandName={brandName}
            watermark={
              watermark ?? (draft ? DRAFT_DOCUMENT_WATERMARK : undefined)
            }
            {...invoiceDocumentContent(invoice)}
          />
        </div>
        <aside className="grid min-w-0 flex-[1_1_280px] gap-5 md:gap-6 print:hidden">
          <Card>
            <CardHeader>
              <CardTitle as="h2">Invoice</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-5">
              <KeyValueList
                // Reference side card: label left, value right-aligned.
                className="grid-cols-[auto_1fr] gap-x-4 gap-y-3 md:grid-cols-[auto_1fr] [&>dd]:mb-0 [&>dd]:text-right"
                items={[
                  {
                    label: "Status",
                    value: <BillingStatusBadge status={status} />,
                  },
                  {
                    label: "Customer",
                    value: linked(
                      invoice.customerName,
                      invoice.customerId,
                      customerHref,
                    ),
                  },
                  ...(invoice.sourceType
                    ? [
                        {
                          label: "Source",
                          value: invoiceSourceLabel(invoice.sourceType),
                        },
                      ]
                    : []),
                  {
                    label: "Subscription",
                    value: invoice.subscriptionId ? (
                      linked(
                        invoice.planLabel ?? (
                          <AdminReference value={invoice.subscriptionId} />
                        ),
                        invoice.subscriptionId,
                        subscriptionHref,
                      )
                    ) : (
                      <NotAvailable label="No subscription" />
                    ),
                  },
                  {
                    label: "Payment",
                    value: settlement ? (
                      linked(
                        <span className="font-mono text-[13px]">
                          {settlement.merchantReference}
                        </span>,
                        settlement.paymentTransactionId,
                        paymentHref,
                      )
                    ) : (
                      <NotAvailable label="No verified payment" />
                    ),
                  },
                  ...(originating
                    ? [
                        {
                          label: "Originating payment",
                          value: linked(
                            <AdminReference value={originating} />,
                            originating,
                            paymentHref,
                          ),
                        },
                      ]
                    : []),
                  ...(collection
                    ? [
                        {
                          label: "Collection",
                          value: (
                            <span className="grid gap-0.5" data-collection="">
                              <span>{collection.label}</span>
                              {collection.details.map((detail) => (
                                <span
                                  className="text-caption text-fg-muted"
                                  key={detail}
                                >
                                  {detail}
                                </span>
                              ))}
                            </span>
                          ),
                        },
                      ]
                    : []),
                  {
                    label: "Receipt",
                    value: invoice.receipt ? (
                      linked(
                        <span className="font-mono text-[13px]">
                          {invoice.receipt.number}
                        </span>,
                        invoice.id,
                        receiptHref,
                      )
                    ) : (
                      <NotAvailable
                        label={
                          invoice.displayStatus === "Paid"
                            ? "Receipt not issued yet"
                            : "No receipt"
                        }
                      />
                    ),
                  },
                ]}
              />
              <div className="grid gap-2">
                {draft ? (
                  <Button
                    aria-describedby="invoice-actions-hint"
                    disabled
                    fullWidth
                    type="button"
                    variant="secondary"
                  >
                    Issue invoice
                  </Button>
                ) : null}
                <Button
                  aria-describedby="invoice-actions-hint"
                  disabled
                  fullWidth
                  leadingIcon={<MailIcon />}
                  type="button"
                  variant="secondary"
                >
                  Resend to customer
                </Button>
                <Button
                  aria-describedby="invoice-actions-hint"
                  disabled
                  fullWidth
                  leadingIcon={<DownloadIcon />}
                  type="button"
                  variant="secondary"
                >
                  Download PDF
                </Button>
                <UnavailableActionHint id="invoice-actions-hint">
                  {draft
                    ? "Manual issuance, resending and PDF download are not available yet."
                    : "Resending and PDF download are not available yet."}
                </UnavailableActionHint>
              </div>
            </CardContent>
          </Card>
          <Card>
            <CardHeader>
              <CardTitle as="h2">Document milestones</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-3">
              <BillingTimeline
                events={milestones}
                formatAt={formatUtcDateTime}
                label="Invoice milestones"
              />
              {invoice.lastStatusTransitionAtUtc ? (
                <p className="text-caption text-fg-muted">
                  Last status change{" "}
                  <time dateTime={invoice.lastStatusTransitionAtUtc}>
                    {formatUtcDateTime(invoice.lastStatusTransitionAtUtc) ??
                      invoice.lastStatusTransitionAtUtc}
                  </time>
                </p>
              ) : null}
              <p className="text-caption text-fg-muted">
                From the dates this invoice records. A complete change history
                is not available.
              </p>
            </CardContent>
          </Card>
        </aside>
      </div>
    </section>
  );
}

function linked(
  label: ReactNode,
  recordId: string | null,
  href?: (recordId: string) => string,
): ReactNode {
  if (!label) return <NotAvailable />;
  if (!recordId || !href) return label;
  return (
    <Link
      className="text-brand-ink hover:underline focus-visible:underline"
      href={href(recordId)}
    >
      {label}
    </Link>
  );
}
