---
type: domain
title: Admin Financial Documents
description:
  Live admin invoices and receipts; four read operations, nullable drafts,
  independent receipt reads, unavailable aggregates and unsupported actions
resource: okf://knowledge/domains/admin-financial-documents
tags: [constraint, admin, billing, invoices, receipts, react-query, bff]
governance: constraint
code_refs:
  [
    apps/admin-portal/src/app/invoices/**,
    apps/admin-portal/src/app/api/v1/admin/financial-document-request.ts,
    apps/admin-portal/src/app/api/v1/admin/invoices/**,
    apps/admin-portal/src/app/api/v1/admin/receipts/**,
    apps/admin-portal/src/features/admin-invoices/**,
    packages/api-client/src/admin-financial-documents/**,
    packages/api-client/src/shared/financial-document-contracts.ts,
    packages/api-react/src/admin-financial-documents/**,
  ]
sources:
  - kind: file
    path: docs/architecture/11-subscriptions-and-billing.md
generated: { at: "2026-12-12T00:00:00Z", by: claude }
status: stable
---

## Contract and ownership

`@template/api-client/admin-financial-documents` owns the handwritten reads
`GET /api/v1/admin/invoices`, `/admin/invoices/{invoiceId}`,
`/admin/receipts` and `/admin/receipts/{receiptId}` (permission
`financial-documents.read`, no step-up). Admin Portal BFF routes parse an
allowlist strictly (unknown, malformed or out-of-range values are `400`; a
non-GUID id is `404` without a backend call), never let a query parameter
override the tenant header, and answer `Cache-Control: no-store, private`.
`@template/api-react/admin-financial-documents` keys every filter, uses
infinite queries for lists and disables detail reads for invalid ids.
Customer and admin operations stay independently authorized; common immutable
party, line, tax, reference, subscription, status and source wire shapes alone
live in `api-client/src/shared/financial-document-contracts.ts`.

## Rules

- Money is an actual decimal amount (`monetary-amounts`); precision comes
  from the currency directory. Lists page by opaque `cursor`/`limit` with
  Load More; never derive totals or page numbers.
- Show backend status names as-is (`Issued` is never relabelled "Due") from
  `displayStatus`; never compute overdue. `InvoiceStatus` (persisted, may
  record `Overdue`) and `InvoiceDisplayStatus` (read-time, also derives
  `Overdue` from the due date; used by presentation and the list `status`
  filter) stay separate types even though their values coincide.
- Filters live in the URL; a sort or filter change restarts paging. Searches
  are debounced into the URL without remounting the list (focus is kept),
  on top of the newest committed filters; URL changes from navigation win.
- A custom issue-date range is edited locally and applied with Apply only
  when complete and valid (half-open UTC days); the last applied range stays
  until then, and no default range is substituted. Drafts have no issue
  date: the filter is inert for Draft, no issue-date bounds are sent, and
  the kept choice returns with another status. Never filter by creation
  date instead.
- Drafts may lack number, issue date, issuer and recipient snapshots: show
  that, never fabricate. Draft print carries the draft watermark; only
  test-only preview fixtures carry the sample watermark.
- Invoices and receipts are separate documents. The receipt page reads the
  receipt by `invoice.receipt.id`, never by invoice id. The backend links
  them through the invoice's settlement payment in the same tenant, so
  before showing or printing, check: response ids match the requested ids,
  same tenant, billing account and currency, receipt payment equals the
  settlement payment (when loaded; never the originating payment), and the
  backlink when present. A missing backlink is valid (asynchronous
  issuance); do not add an amount check. A paid invoice without a receipt
  shows "not issued yet".
- Retry the record at fault: the invoice for invoice failures and for a
  missing or invalid receipt reference, the receipt for receipt failures,
  both for a mismatch; never run the receipt read without a valid id.
- Settlement (`settlement`) and payment availability (`collection`) are
  distinct. Availability describes the collection mechanism or state
  ("Automatic collection via saved payment method"), never a completed
  collection; only verified settlement means paid. Show milestones only from
  real timestamps, never a reconstructed history.
- **Invoice summary.** `GET /api/v1/admin/invoices/summary` requires
  `financial-documents.read`. Optional tenantId, currencyCode and half-open
  issuedFromUtc/issuedToUtc bounds yield invoiceCount, invoiced, collected,
  outstanding and overdue per currency with currencyDecimalPlaces. All four
  tile amounts exist, but the summary cannot mirror every list filter
  (status, customer, number or source). No frontend operation, hook or BFF
  consumes it. Tiles stay unavailable and never total cursor pages.
- Unavailable in the frontend: filtered
  list CSV export (no backend endpoint), resend, manual issuance and payment.
- Email PDF uses bodyless POSTs to `/api/v1/admin/invoices/{invoiceId}/export` and
  `/api/v1/admin/receipts/{receiptId}/export` with `financial-documents.read`.
  Require a numbered non-draft invoice or a validated receipt. Preserve cross-tenant
  reads and address only the verified administrator. Reuse the key on retries.
  See customer-financial-documents for the shared PDF key lifecycle and
  admin-audit-history for the limits of portal type checks.
- PDF requests require a non-empty UUID `Idempotency-Key` and return `202` with
  an export id. Private generation leads to generic `ExportReady`; authenticated
  status/download revalidate the requester and current permission. Notification
  payloads never contain presigned storage URLs. Browser Print is a separate
  local action and remains live.
- Related payment and subscription links show only when the caller may read
  them (`payments.read`, `subscriptions.read`).
