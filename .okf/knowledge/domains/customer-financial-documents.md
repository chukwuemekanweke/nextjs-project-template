---
type: domain
title: Customer Financial Documents
description:
  Live owner-scoped customer invoices and subscription receipts, cursor paging,
  immutable snapshots, billing-history links and unsupported actions
resource: okf://knowledge/domains/customer-financial-documents
tags: [constraint, customer, billing, invoices, receipts, react-query, bff]
governance: constraint
code_refs:
  [
    apps/user-portal/src/app/exports/**,
    apps/user-portal/src/app/api/exports/**,
    apps/user-portal/src/app/billing/invoices/**,
    apps/user-portal/src/app/billing/receipts/**,
    apps/user-portal/src/app/api/billing/invoices/**,
    apps/user-portal/src/app/api/billing/receipts/**,
    apps/user-portal/src/features/billing-documents/**,
    apps/user-portal/src/app/billing/billing-history-card.tsx,
    packages/api-client/src/financial-documents/**,
    packages/api-client/src/shared/financial-document-contracts.ts,
    packages/api-react/src/financial-documents/**,
  ]
sources:
  - kind: file
    path: docs/architecture/11-subscriptions-and-billing.md
generated: { at: "2026-12-13T00:00:00Z", by: codex }
status: stable
---

`@template/api-client/financial-documents` owns the customer-only reads `GET
/api/v1/invoices`, `/invoices/{invoiceId}`, `/receipts` and
`/receipts/{receiptId}`. User Portal browser calls are rewritten to authenticated
same-origin BFF routes under `/api/billing`; the BFF forces the configured
Stakeholder owner and never accepts a UI tenant override. Do not use admin
endpoints, admin permissions or admin query contracts for customer reads.
Customer and admin operations remain separate; only common immutable party,
line, tax, reference, subscription, status and source wire shapes live in the
neutral `api-client/src/shared/financial-document-contracts.ts` module.

Lists use opaque `cursor`/`limit` and `items`/`nextCursor`. URL state plus
`useCursorNavigation` supplies previous/next history; filter changes drop the
cursor, and invalid or empty continuation pages offer first-page recovery.
Calendar-date URL filters are validated before UTC conversion; impossible or
inverted ranges make no request and offer a clear-filter recovery.
Invoice filters are display status (never Draft) and issue dates. Receipt lists
must send one backend `source` per request: `SubscriptionPurchase` or
`SubscriptionRenewal`. Never request a mixed page and remove `WalletTopUp`
client-side.

Every React Query key nests under the billing-owner type. Detail reads reject
malformed ids, verify the returned id, and map `404` to the same not-found view
for absent and inaccessible documents. Wallet receipt detail is also not found
in this subscription-only feature.

Render invoice `displayStatus`, immutable issuer/recipient snapshots, lines,
tax, discounts and authoritative totals exactly as returned. Money is an actual
decimal amount and uses currency-directory precision; never rescale or recompute
totals. Payment availability communicates automatic collection, processing,
method-required, ended, settlement-pending and unsupported states; there is no
Pay action. Unknown availability is safely unsupported.
Invoice detail polling is bounded and runs only while backend availability is
`PaymentInProgress` or `SettlementPending`; unknown issuance eligibility uses
an explicit refresh instead of an unbounded timer.

Receipts prove completed payments and have no lifecycle status. Their invoice
reference and breakdown are independently nullable while asynchronous issuance
completes. Billing history links only real `invoiceId` and `receiptId` values;
successful rows without references say documents are not yet available, and a
failed renewal may link an invoice without a receipt. Browser Print is live;
Email PDF sends bodyless POSTs to `/api/v1/invoices/{invoiceId}/export` or
`/api/v1/receipts/{receiptId}/export`. Recheck the receipt id and subscription
source at the BFF. Offer numbered non-drafts. Reuse the UUID Idempotency-Key
on ambiguous retries. A 202 includes exportId and status even on replay.
Deploy authenticated `/exports/{exportId}` before enabling requests. Only
InvoicePdf and ReceiptPdf are allowed at `/api/exports`. See admin-audit-history
for shared redemption. Resend, invoice payment and wallet remain unsupported.

Both portals own separate in-memory PDF attempts for their configured tenant.
Keep one UUID per kind and document across remounts, ambiguous failures, local
abort and token refresh. Only retry explicitly. Retire on valid 202 or explicit
conflict cancellation. Clear on termination or authentication replacement.
Full reloads lose unresolved keys.
