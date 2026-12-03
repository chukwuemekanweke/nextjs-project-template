"use client";

import Link from "next/link";
import { BillingDocument } from "@template/dashboard-ui/documents";
import { Button, PrinterIcon } from "@template/ui-core";
import { AdminDetailHeader } from "@/components/admin-patterns";
import {
  ScopedIntegrationIndicator,
  ScopedSampleDisclosure,
} from "@/components/integration-status";
import type { AdminDetailState } from "../admin-billing-shared/billing-model";
import {
  BillingDetailFallback,
  BillingStatusBadge,
} from "../admin-billing-shared/billing-sections";
import {
  receiptDocumentContent,
  type AdminInvoiceDetail,
} from "./invoices-model";

/**
 * Receipt for a paid invoice (reference `PrintReceipt`): header with print,
 * then the receipt sheet. In print only the sheet remains, including its
 * watermark when one is given.
 */
export function InvoiceReceiptScreen({
  brandName,
  invoiceHref,
  onRetry,
  state,
  watermark,
}: Readonly<{
  brandName: string;
  /** The receipt's invoice page. */
  invoiceHref?: string;
  onRetry?: () => void;
  state: AdminDetailState<AdminInvoiceDetail>;
  watermark?: string;
}>) {
  if (state.state !== "ready") {
    return (
      <BillingDetailFallback
        backLink={invoiceHref ? <Link href={invoiceHref}>Invoice</Link> : null}
        onRetry={onRetry}
        resourceLabel="Receipt"
        state={state}
      />
    );
  }
  const invoice = state.record;
  return (
    <section className="grid gap-5 md:gap-6">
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
          back={
            invoiceHref
              ? { href: invoiceHref, label: invoice.invoiceNumber }
              : undefined
          }
          badges={
            <>
              <ScopedIntegrationIndicator />
              <BillingStatusBadge status={{ label: "Paid", tone: "success" }} />
            </>
          }
          meta={[invoice.customerName, invoice.planLabel]
            .filter(Boolean)
            .join(" · ")}
          monoTitle
          title={invoice.receiptNumber ?? invoice.invoiceNumber}
        />
        <ScopedSampleDisclosure className="mt-4" />
      </div>
      <BillingDocument
        brandName={brandName}
        watermark={watermark}
        {...receiptDocumentContent(invoice)}
      />
    </section>
  );
}
