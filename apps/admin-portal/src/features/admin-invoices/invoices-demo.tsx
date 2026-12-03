"use client";

import { usePathname, useRouter, useSearchParams } from "next/navigation";
import { parseAdminRangePreset } from "@/components/admin-patterns";
import { DemoDataScope } from "@/components/integration-status";
import { branding } from "@/config/env";
import { demoRange } from "../admin-demo-shared/demo-calendar";
import { demoListPage, parseDemoPage } from "../admin-demo-shared/demo-list";
import { InvoiceDetailScreen } from "./invoice-detail";
import { InvoiceReceiptScreen } from "./invoice-receipt";
import {
  DEFAULT_INVOICE_DEMO_FILTERS,
  SAMPLE_DOCUMENT_WATERMARK,
  filterDemoInvoices,
  invoiceDetailDemoState,
  invoicesDemoSummary,
  receiptDemoState,
  type InvoiceDemoFilters,
} from "./invoices-demo-data";
import { InvoicesScreen } from "./invoices-list";

/*
 * Published invoices and receipts on sample documents (no backend
 * capability yet, BE-DS-007). Every sheet carries the printed watermark;
 * resend, PDF and export stay disabled; customer and payment references
 * are not linked to live user or payment pages.
 */

const DISCLOSURE = "Demonstration invoices — not valid financial documents";
const invoiceHref = (invoiceId: string) =>
  `/invoices/${encodeURIComponent(invoiceId)}`;
const STATUSES = ["Paid", "Due", "Overdue"];

export function InvoicesDemo() {
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const filters: InvoiceDemoFilters = {
    range:
      parseAdminRangePreset(params.get("range")) ??
      DEFAULT_INVOICE_DEMO_FILTERS.range,
    status: STATUSES.includes(params.get("status") ?? "")
      ? params.get("status")!
      : "",
  };
  const page = parseDemoPage(params.get("page"));

  function navigate(next: InvoiceDemoFilters, nextPage = 1) {
    const search = new URLSearchParams();
    if (next.status) search.set("status", next.status);
    if (next.range !== DEFAULT_INVOICE_DEMO_FILTERS.range) {
      search.set("range", next.range);
    }
    if (nextPage > 1) search.set("page", String(nextPage));
    const query = search.toString();
    router.replace(query ? `${pathname}?${query}` : pathname, {
      scroll: false,
    });
  }

  return (
    <DemoDataScope disclosure={DISCLOSURE}>
      <InvoicesScreen
        detailHref={(row) => invoiceHref(row.id)}
        filters={filters}
        filtersRange={demoRange(filters.range)}
        onFiltersChange={(next) => navigate(next)}
        onPageChange={(next) => navigate(filters, next)}
        state={demoListPage(filterDemoInvoices(filters), page)}
        summary={invoicesDemoSummary()}
      />
    </DemoDataScope>
  );
}

export function InvoiceDetailDemo({
  invoiceId,
}: Readonly<{ invoiceId: string }>) {
  return (
    <DemoDataScope disclosure={DISCLOSURE}>
      <InvoiceDetailScreen
        backHref="/invoices"
        brandName={branding.productName}
        receiptHref={(id) => `${invoiceHref(id)}/receipt`}
        state={invoiceDetailDemoState(invoiceId)}
        subscriptionHref={(id) => `/subscriptions/${encodeURIComponent(id)}`}
        watermark={SAMPLE_DOCUMENT_WATERMARK}
      />
    </DemoDataScope>
  );
}

export function InvoiceReceiptDemo({
  invoiceId,
}: Readonly<{ invoiceId: string }>) {
  return (
    <DemoDataScope disclosure={DISCLOSURE}>
      <InvoiceReceiptScreen
        brandName={branding.productName}
        invoiceHref={invoiceHref(invoiceId)}
        state={receiptDemoState(invoiceId)}
        watermark={SAMPLE_DOCUMENT_WATERMARK}
      />
    </DemoDataScope>
  );
}
