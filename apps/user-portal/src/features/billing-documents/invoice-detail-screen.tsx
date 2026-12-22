"use client";

import { BillingDocument } from "@template/dashboard-ui/documents";
import {
  Badge,
  Button,
  Card,
  CardContent,
  CardHeader,
  CardTitle,
  MailIcon,
  RefreshIcon,
  buttonVariants,
  formatMoney,
} from "@template/ui-core";
import Link from "next/link";
import {
  describeInvoiceStatus,
  formatDocumentDate,
  invoiceDocumentContent,
  invoicePageDescription,
  type DocumentReadState,
  type UserInvoice,
} from "./billing-documents-model";
import {
  DocumentBack,
  DocumentLayout,
  DocumentPageHeader,
  DocumentStateFallback,
  SummaryRows,
  type DocumentBackLink,
} from "./document-parts";

/*
 * User invoice detail (reference `UserInvoiceDetail-{due,overdue,paid}*`):
 * one responsive, theme-aware composition; the variant comes from the
 * status. This component serves the live customer route and isolated preview
 * fixtures. There is no Pay action: no integration can pay an
 * invoice, so a due or overdue invoice never offers one. "View receipt"
 * links only with a receipt id and a caller-supplied URL builder.
 */

export function InvoiceDetailScreen({
  back,
  brandName,
  onRetry,
  receiptHref,
  refreshing = false,
  state,
}: Readonly<{
  back?: DocumentBackLink;
  /** Product name for the document brand mark. */
  brandName: string;
  onRetry?: () => void;
  receiptHref?: (receiptId: string) => string;
  refreshing?: boolean;
  state: DocumentReadState<UserInvoice>;
}>) {
  if (state.state !== "ready") {
    return (
      <section className="grid gap-5 md:gap-6">
        <DocumentBack back={back} />
        <DocumentStateFallback
          back={back}
          noun="Invoice"
          onRetry={onRetry}
          state={state}
        />
      </section>
    );
  }

  const invoice = state.document;
  const status = describeInvoiceStatus(invoice.status);
  const outstanding = status.variant === "due" || status.variant === "overdue";
  const due = formatDocumentDate(invoice.dueAtUtc);
  const paidOn = formatDocumentDate(invoice.payment?.paidAtUtc);
  const receiptId = invoice.payment?.receiptId;
  const collectionMessage = describeCollection(invoice.collection);
  const amount =
    outstanding && invoice.amountDue !== null
      ? { label: "Amount due", value: invoice.amountDue }
      : { label: "Total", value: invoice.total };

  return (
    <section
      className="grid gap-5 md:gap-6"
      data-invoice-variant={status.variant}
    >
      <DocumentBack back={back} />
      <DocumentPageHeader
        description={invoicePageDescription(invoice)}
        title={`Invoice ${invoice.invoiceNumber}`}
      />
      <DocumentLayout
        aside={
          <Card>
            <CardHeader>
              <CardTitle as="h2">Summary</CardTitle>
            </CardHeader>
            <CardContent className="grid gap-4">
              {status.variant === "overdue" ? (
                <p className="text-small text-danger">
                  {due ? `Overdue since ${due}.` : "This invoice is overdue."}
                </p>
              ) : null}
              <SummaryRows
                rows={[
                  {
                    label: "Status",
                    value: <Badge tone={status.tone}>{status.label}</Badge>,
                  },
                  {
                    label: amount.label,
                    value: (
                      <strong className="font-semibold">
                        {formatMoney(amount.value, invoice.currencyCode, {
                          decimalPlaces: invoice.decimalPlaces,
                        })}
                      </strong>
                    ),
                  },
                  ...(outstanding && due
                    ? [{ label: "Due date", value: due }]
                    : []),
                  ...(status.variant === "paid" && paidOn
                    ? [{ label: "Paid on", value: paidOn }]
                    : []),
                ]}
              />
              {collectionMessage ? (
                <p className="text-small text-fg-muted">{collectionMessage}</p>
              ) : null}
              <div className="grid gap-2">
                {receiptId && receiptHref ? (
                  <Link
                    className={buttonVariants({
                      fullWidth: true,
                      variant: "secondary",
                    })}
                    href={receiptHref(receiptId)}
                  >
                    View receipt
                  </Link>
                ) : null}
                {status.variant === "paid" && !receiptId ? (
                  <div className="grid gap-2 text-center">
                    <p className="text-caption text-fg-muted">
                      Receipt not yet available.
                    </p>
                    {onRetry ? (
                      <Button
                        fullWidth
                        leadingIcon={<RefreshIcon />}
                        loading={refreshing}
                        onClick={onRetry}
                        type="button"
                        variant="secondary"
                      >
                        {refreshing ? "Checking…" : "Check for receipt"}
                      </Button>
                    ) : null}
                  </div>
                ) : null}
                <Button
                  aria-describedby="document-actions-hint"
                  disabled
                  fullWidth
                  leadingIcon={<MailIcon />}
                  type="button"
                  variant="ghost"
                >
                  Email me a copy
                </Button>
              </div>
            </CardContent>
          </Card>
        }
      >
        <BillingDocument
          brandName={brandName}
          {...invoiceDocumentContent(invoice)}
        />
      </DocumentLayout>
    </section>
  );
}

function describeCollection(
  invoice: UserInvoice["collection"],
): string | undefined {
  switch (invoice.availability) {
    case "AutomaticCollection": {
      const next = formatDocumentDate(invoice.nextAttemptAtUtc);
      return next
        ? `Automatic collection will be retried on ${next}.`
        : "Automatic collection will retry using your saved payment method.";
    }
    case "PaymentInProgress":
      return "Payment is being processed. No action is needed.";
    case "PaymentMethodRequired":
      return "Automatic collection is waiting for a valid payment method.";
    case "CollectionEnded":
      return "Automatic collection has ended. Contact support for help.";
    case "SettlementPending":
      return "Payment was received and settlement is being finalized.";
    case "NotSupported":
      return "Online payment is not available for this invoice.";
    default:
      return ["Paid", "Void"].includes(invoice.availability)
        ? undefined
        : "Online payment is not available for this invoice.";
  }
}
