---
type: domain
title: Subscriptions and Billing
description:
  Backend-authoritative plans, idempotent checkout, purchase-status polling,
  state-aware Billing page, period-end cancellation, and admin plan and
  subscription management
resource: okf://knowledge/domains/subscriptions
tags: [constraint, domain, subscriptions, billing, payments, idempotency]
governance: constraint
code_refs:
  [
    packages/api-client/src/subscriptions/**,
    packages/api-react/src/subscriptions/**,
    packages/ui-core/src/formatting/**,
    apps/public-portal/src/components/subscription-pricing.tsx,
    apps/public-portal/src/lib/subscription-pricing.ts,
    apps/public-portal/src/lib/subscription-plans.ts,
    apps/user-portal/src/app/billing/**,
    apps/user-portal/src/app/api/billing/**,
    apps/user-portal/src/config/billing.ts,
    apps/user-portal/src/lib/billing-*.ts,
    apps/user-portal/src/lib/checkout-*.ts,
    apps/user-portal/src/lib/payment-return.ts,
    apps/user-portal/src/lib/use-checkout-attempt.ts,
    apps/user-portal/src/features/billing-documents/**,
    apps/admin-portal/src/features/admin-invoices/**,
    packages/api-client/src/admin-subscription-plans/**,
    packages/api-client/src/admin-subscriptions/**,
    packages/api-client/src/admin-tenants/**,
    packages/api-react/src/admin-subscription-plans/**,
    packages/api-react/src/admin-subscriptions/**,
    packages/api-react/src/admin-tenants/**,
    apps/admin-portal/src/features/admin-plans/**,
    apps/admin-portal/src/features/admin-subscriptions/**,
    apps/admin-portal/src/app/api/v1/admin/subscription-plans/**,
    apps/admin-portal/src/app/api/v1/admin/subscriptions/**,
    apps/admin-portal/src/app/api/v1/admin/tenants/**,
  ]
sources:
  - kind: file
    path: docs/architecture/11-subscriptions-and-billing.md
  - kind: file
    path: packages/api-client/src/subscriptions/contracts.ts
generated: { at: "2026-11-26T00:00:00Z", by: human }
status: stable
---

The backend owns plans, prices, currencies, intervals, provider eligibility,
purchases, payment outcomes, activation, renewals, cancellation, and history.
The frontend never computes amounts, dates, or entitlements. Amounts are
actual decimal currency amounts on the wire (see `monetary-amounts`); format
them only with `formatMoney` (`@template/ui-core`), which uses decimal
strings, not floating point. Billing-history and purchase-status rows carry
nullable `invoiceId`/`invoiceNumber`/`receiptId`/`receiptNumber` (wallet
top-up detail: receipt only). Issuance is asynchronous: `null` is a normal
state after a succeeded payment, never a failure; never fabricate numbers and
never link to preview documents as real records.

- `api-client/src/subscriptions` holds handwritten contracts and the seven
  customer operations. Owner-scoped calls take `BillingAccountOwnerType`
  (`Stakeholder` | `Tenant`), never a BillingAccount id.
  `purchaseSubscription(request, idempotencyKey)` sets `Idempotency-Key`.
- `api-react/src/subscriptions` nests every customer key under
  `["subscriptions", "owner", ownerType]`. Current subscription maps `404` to
  `null`. Purchase-status polling uses `refetchInterval` while
  `shouldContinuePolling`, bounded by `maxPolls`; `pollingExhausted` is a
  processing state, not a failure. Invalidate only the owner's purchases,
  current subscription, and billing history.
- User Portal owner type comes only from `resolveBillingOwnerType()`
  (`Stakeholder`). Authenticated operations go through per-operation BFF
  routes under `/api/billing`, rewritten in `browser-api.ts`; User Portal plans
  go directly to the API.
- Public Portal plans load in Server Components (`loadSubscriptionPlans`,
  anonymous server client, data cache `revalidate: 60`, tag
  `subscription-plans`). Pages call `connection()` so builds never hit the API;
  no browser CORS is needed. Load failures render an unavailable state.
  Only `/pricing` loads plans (streamed behind `PlanGridSkeleton`); with
  several offered intervals a Monthly/Yearly switch shows server-prepared
  cards per interval (`toPricingIntervals`), each linking checkout with that
  `billingInterval`. No savings or "most popular" labels are computed.
- One checkout attempt (selection, UUID key, purchase id) lives in
  `localStorage`, shared across tabs so a hosted checkout can return in a new
  tab. Reuse the key for identical unsettled retries; new key for any changed
  field, settled attempt, or definitive 400/403/404/409. Keep it on network,
  timeout, 5xx, 401, and 429. The submitter also holds its unresolved attempt
  in memory and discards only by matching key, so tabs cannot clobber each
  other's retries. A purchase-status 404 forgets the attempt naming that
  purchase. It is navigation state only; logout clears it.
- Navigate only to a backend `paymentLink` that is absolute HTTPS. Render
  documented `BankTransfer` fields. Do not invent `Card` or other flows.
- Provider returns land on `/billing/checkout/success`, `/cancelled`, or the
  hint-free `/return`, all rendering `PaymentReturn`. Exactly one valid
  backend-appended `purchaseId` is primary; when absent, a valid remembered
  Stakeholder attempt is the fallback. Invalid/repeated explicit ids never
  fall back. Remembered plan/interval metadata is used only when its purchase
  matches. Outcome comes only from owner-scoped purchase status via
  `resolvePaymentReturnView`; a route is only a wording hint. Confirmed
  canonical navigation preserves the validated purchase id and forwards no
  other provider parameters; storage recovery also adds that id to the current
  return URL. Definitive 401/403/404 responses suppress cached purchase
  presentation and terminal navigation. Terminal/404 storage updates match
  purchase id, and return navigation never creates a purchase.
- Bachs subscription `success_url`/`cancel_url` come from backend config
  `Payments:Bachs:ReturnUrls:SubscriptionPurchase:SuccessUrl`/`CancelUrl`; the
  backend appends `purchaseId`. Public environment URLs, provider credentials,
  and webhooks remain deployment configuration. Bachs cancellation can remain
  pending until reconciliation. Only confirmed `PaymentCancelled` reads as
  cancelled; `PaymentFailed` remains a failure on every return route.
- `autoRenew` is the stored customer preference and is sent unchanged even
  when the initial provider reports `supportsRecurringPayments: false`.
  Checkout and current-subscription copy must not guarantee a recurring charge:
  it requires a supported method and valid authorization, which the customer
  contracts do not expose.
- `/billing` is the single entry point. `lib/billing-view.ts` owns every
  layout rule: the current-subscription result picks the view (loading and
  errors are never "no subscription"; only `404`/`null` or an ended lifecycle
  shows plans; `Pending` shows recovery with no checkout links; Active,
  PastDue, cancelling, Scheduled, and unknown show the subscription card;
  an ended subscription the endpoint does return is kept as
  `discovery.ended` for the banner, never as an entitlement).
  Plan count picks the layout (1 centered, 2 columns, 3+ expanded grid).
  History is always inline for a subscription, hidden when empty, inline with
  0-2 plans, and replaced by a `/billing/history` link with 3+ plans. Keep new
  rules there, not in components.
- A plan offers one price per interval in `prices`; read it only through the
  `api-client` helpers (`subscriptionPlanPrices`, `defaultSubscriptionPlanPrice`),
  which also accept the legacy single `price`/`billingInterval`. Purchases send
  the chosen `billingInterval`; it is part of the checkout attempt (a change
  means a new key), forwarded by the BFF, and carried in checkout links as
  `?planId=&billingInterval=`. Never accept an interval the plan does not offer.
- Plan cards use backend data only: name, `prices`, `description`, and
  `features` (via `planCardContent`). Never add local, placeholder, or
  inferred copy, tier labels, or recommendations. The grid shows a
  Monthly/Yearly toggle when several intervals exist; the checkout plan picker
  reuses `SubscriptionPlanGrid`.
- Billing history keeps all seven columns (date, plan, period, amount, status,
  provider, reference); below `md` rows stack with every field (OD-02). No
  status filter, CSV export, or invoice/receipt/detail row action: the contract
  has no filter, export, or `purchaseId` on rows. It pages with opaque
  `cursor`/`limit` and `nextCursor`; no total record count is displayed. Nullable
  invoice/receipt references remain unlinked until live document routes exist.
- Redesigned billing views (Trello FE-UI-010) word backend facts through pure
  helpers in `lib/billing-presentation.ts` (summary line, period bar, provider
  description, next-step disclosure, purchase timeline from recorded
  timestamps only). States the live endpoint does not return (past due,
  cancelling, expired, unknown) are covered by typed fixtures in
  `app/billing/__fixtures__/`, imported only by tests (a test enforces it).
- Public pricing CTAs link to User Portal `/billing/checkout?planId=&billingInterval=`; the
  proxy and validated `returnTo` carry the plan through sign-in/registration.

- Admin Portal `/plans` (CAF-FE-014, `subscriptions.read` /
  `subscriptions.plans.manage`) and `/subscriptions`,
  `/subscriptions/[subscriptionId]` (CAF-FE-015, `subscriptions.read` /
  `subscriptions.manage`) are live on `api/v1/admin/subscription-plans` and
  `api/v1/admin/subscriptions`; `/subscriptions/allocate` (CAF-FE-016,
  `subscriptions.allocate`) is live on `api/v1/admin/subscriptions/allocations`
  and the tenant directory `api/v1/admin/tenants`. `/analytics/subscriptions`
  (CAF-FE-017) is live on `api/v1/admin/subscriptions/analytics`; see
  `admin-subscription-analytics`. `/invoices`,
  `/invoices/[invoiceId]` and its `/receipt` stay on watermarked sample data
  (`admin-demo-data`).
- Allocation picks a tenant from the directory (search, opaque cursor), a
  user only inside that tenant (send the backend `stakeholderId`, never the
  `userId`), an active plan and an interval it offers; dates are optional UTC
  and the period end is backend-computed. `autoRenew` is always `false` and
  `allocationSource` `AdminAllocation` (the BFF rejects anything else); the
  reason is required and trimmed (max 1000). The `idempotencyKey` (body) is
  reused for a retry of the unchanged request and replaced when it changes;
  never retry automatically. `201` created and `200` replay both navigate to
  `/subscriptions/{subscriptionId}` with distinct copy. Errors carry no stable
  codes: map by status and validation field. A tenant-directory `403` hides
  the Allocate entry point (tokens carry no permissions).
- Every admin plan/subscription write (plan create, update, activation;
  immediate cancellation; cancellation at period end; purchase fulfillment
  retry; allocation) goes through `withAdminStepUp` (see `authentication`) with the step-up
  operation names exported by the api-client; BFF routes allowlist and
  re-validate the exact backend body and never forward the code. Plan forms
  use `useValidatedForm` + `parseMoneyInput` (actual decimal prices sent as
  exact JSON numbers, validated against the currency directory's
  `decimalPlaces`);
  cancellation reasons are required, the retry reason is optional. A retry
  returns `202`: show "requested", never "fulfilled".
- Admin gaps (show a reason, never invent): plan currency _options_ come only
  from existing plans (creation is disabled with none; the currency directory
  supplies price precision only),
  no subscriber counts, no subscription search (status, plan, owner type and
  renewal filters only), no reactivation, no admin lifetime totals. The list
  pages by opaque `nextCursor` ("Load more"). A complimentary allocation's
  nominal price is never shown as a recurring charge.
- Invoices and receipts (Trello FE-UI-018) are preview-only: the backend has
  no invoice/receipt entity or operation (DR-160; deferred to BE-DS-007,
  https://trello.com/c/8JZSDXfH). `features/billing-documents`
  (User Portal) and `features/admin-invoices` (Admin Portal) hold local models,
  screens and test-only fixtures on the shared `BillingDocument`; no route,
  navigation item, adapter or history/purchase/wallet link exists. Variants
  come from the status only (overdue never from the clock); there is no Pay
  action, and PDF, email, resend, export and filters stay disabled with a
  reason; Print uses the browser; links use document ids only, never purchase ids or payment references; a
  successful payment is never shown as a receipt.
  Future live invoice and receipt lists (`GET /api/v1/invoices`, `/receipts`,
  `/admin/invoices`, `/admin/receipts`) use `cursor`/`limit` and
  `items`/`nextCursor` (backend PR #116), never the offset contract from PR
  #114. Cursors are sort-aware (invoices: IssuedAt, DueAt, PaidAt, Total,
  Number; receipts: IssuedAt, PaidAt, Amount, Number; asc/desc); changing sort
  field or direction resets the cursor, a mismatched cursor returns HTTP 400
  (recover to the first page), and the frontend never decodes or constructs
  those tokens.

Unsupported by the backend customer API: upgrades, downgrades, proration,
refunds, invoices/receipts, resume, and immediate cancellation. Do not add them
without backend endpoints. Customer reads (including the active-only plan
list) are never admin inventories; admin screens use only the admin
operations.
