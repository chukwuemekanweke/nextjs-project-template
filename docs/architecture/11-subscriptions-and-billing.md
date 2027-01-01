# Subscriptions and billing

[Architecture index](README.md) · [Documentation index](../README.md)

The frontend presents the customer subscription journey implemented by the backend's subscription billing API (backend PR #80, `docs/architecture/subscription-billing-api.md` in the backend repository). The backend is authoritative for plans, prices, currencies, intervals, payment-provider eligibility, purchases, payment outcomes, activation, renewals, cancellation, and billing history. The frontend owns presentation, API integration, user interaction, cache state, and navigation. It never computes prices, dates, or entitlements.

## Contents

- [Billing lifecycle overview](#billing-lifecycle-overview)
- [API client](#api-client)
- [Billing owner context](#billing-owner-context)
- [BFF routing](#bff-routing)
- [React Query integration](#react-query-integration)
- [Pricing and authentication handoff](#pricing-and-authentication-handoff)
- [Checkout](#checkout)
  - [Idempotency-key lifecycle](#idempotency-key-lifecycle)
  - [Payment instructions and hosted checkout](#payment-instructions-and-hosted-checkout)
  - [Return from hosted checkout](#return-from-hosted-checkout)
- [Purchase status and polling](#purchase-status-and-polling)
- [Billing page](#billing-page)
- [Invoices and receipts](#invoices-and-receipts)
- [Cancellation at period end](#cancellation-at-period-end)
- [Admin plans and subscriptions](#admin-plans-and-subscriptions-caf-fe-014-caf-fe-015)
- [Known backend gaps and limitations](#known-backend-gaps-and-limitations)

## Billing lifecycle overview

The customer selects `planId` on Public Portal `/pricing`, opens User Portal `/billing/checkout`, and signs in with a validated `returnTo` when needed. The portal sends the purchase through the Billing BFF with an `Idempotency-Key`; the BFF calls the backend and returns either a hosted payment link or bank-transfer instructions. After hosted payment, the provider returns the browser to the configured success or cancel URL. The browser then polls the Billing BFF, which reads the current purchase status from the backend and returns it to the browser. The same BFF boundary serves current-subscription and billing-history reads and cancellation-at-period-end requests.

## API client

`packages/api-client/src/subscriptions` follows the payments module layout (`contracts.ts`, `operations.ts`, `subscriptions.client.ts`, `index.ts`) and is exported as `@template/api-client/subscriptions` and as `api.subscriptions` on the aggregate client. Contracts preserve backend camelCase names and nullability. Monetary fields (plan `prices[].price`, `planPrice`, `amount`) are actual decimal currency amounts (NGN 1,500.50 is `1500.50`) and are never rescaled. A plan is a package that offers one price per billing interval in `prices` (monthly and yearly are the same plan). Read prices through `subscriptionPlanPrices`, `findSubscriptionPlanPrice`, and `defaultSubscriptionPlanPrice` (preferred interval, else `Monthly`, else first); they also accept the legacy single `price`/`billingInterval` shape while backends migrate. Plan `description` and `features` are card content configured in the backend; they never affect price, interval, or entitlement. `PurchaseSubscriptionMutationRequest` requires the chosen `billingInterval`. Enumerated response fields are typed as `string` because the backend may add values; the module exports the documented literal lists (`subscriptionPurchaseStatuses`, `subscriptionLifecycleStatuses`, `subscriptionPaymentMethodTypes`, `subscriptionBillingIntervals`, `billingAccountOwnerTypes`) for presentation code to narrow against.

| Operation                       | Route                                                           |
| ------------------------------- | --------------------------------------------------------------- |
| `listSubscriptionPlans`         | `GET /api/v1/subscription-plans` (anonymous)                    |
| `listEligiblePaymentProviders`  | `GET /api/v1/subscription-plans/{planId}/payment-providers`     |
| `purchaseSubscription`          | `POST /api/v1/subscriptions/purchases`                          |
| `getSubscriptionPurchaseStatus` | `GET /api/v1/subscriptions/purchases/{purchaseId}`              |
| `getCurrentSubscription`        | `GET /api/v1/subscriptions/current`                             |
| `getBillingHistory`             | `GET /api/v1/subscriptions/billing-history`                     |
| `cancelSubscriptionAtPeriodEnd` | `POST /api/v1/subscriptions/current/cancellation-at-period-end` |

Owner-scoped operations take a `BillingAccountOwnerType` (`Stakeholder` or `Tenant`) query parameter or body field. No operation accepts a BillingAccount id; the backend derives the account from the authenticated actor. `purchaseSubscription(request, idempotencyKey)` requires a non-empty UUID and always sets the `Idempotency-Key` header itself.

## Billing owner context

The User Portal resolves the owner type in one place, `resolveBillingOwnerType()` in `apps/user-portal/src/config/billing.ts`. It returns `Stakeholder`: User Portal billing is personal. A product that bills the tenant organization changes that resolution; the backend remains responsible for authorizing who may act for a tenant-owned account.

## BFF routing

Authenticated subscription operations run through same-origin Route Handlers under `apps/user-portal/src/app/api/billing/**`, one handler per operation, using the request-scoped server client so the HttpOnly access token never reaches browser JavaScript. `createUserPortalBrowserApi` rewrites only those six backend paths (matched from `subscriptionsOperations`) to `/api/billing/...`, preserving the query string and headers, so `sessionFetch` refresh coordination applies. Handlers validate the owner type, forward only documented purchase fields, require a valid `Idempotency-Key`, and return failures through `apiRouteError`. The public plan list is called directly against the API, like reference data.

## React Query integration

`packages/api-react/src/subscriptions` provides keys, query/mutation options, and hooks: `useSubscriptionPlans` (used by the User Portal plan picker and checkout), `useEligiblePaymentProviders`, `usePurchaseSubscription`, `useSubscriptionPurchaseStatus`, `useCurrentSubscription`, `useBillingHistory`, and `useCancelSubscriptionAtPeriodEnd`.

```ts
subscriptionKeys.plans(); // ["subscriptions", "plans"]
subscriptionKeys.current("Stakeholder"); // ["subscriptions", "owner", "Stakeholder", "current"]
subscriptionKeys.purchaseStatus("Stakeholder", id);
subscriptionKeys.billingHistory("Stakeholder", { cursor: "opaque", limit: 20 });
```

Every customer key is nested under the owner scope, so Tenant and Stakeholder data never share cache entries. Logout clears the whole query cache. `currentSubscriptionQueryOptions` maps the backend's `404` to `null`, an expected empty state. Billing history keeps the previous cursor result while the next one loads.

Invalidation is narrow: a successful purchase invalidates the owner's purchases, current subscription, and billing history; cancellation invalidates only the owner's current subscription; when the status hook observes a settled purchase (`isTerminal`) it refreshes the owner's current subscription and billing history. Mutations never retry automatically.

## Pricing and authentication handoff

The Public Portal loads plans on the server. The `/pricing` page's streamed `Plans` Server Component calls `loadSubscriptionPlans()` (`src/lib/subscription-plans.ts`), which uses an anonymous request-scoped server client (`src/lib/server-api.ts`, runtime `API_BASE_URL` and `TENANT_ID`) and a Next.js data-cache request (`revalidate: 60`, tag `subscription-plans`). It calls `connection()` so the page renders per request and `next build` never contacts the API; the cached plan response keeps that cheap. A failed load becomes an `unavailable` result rendered as an error message rather than a failed page. Because the browser never calls the API, no CORS rule is needed for the Public Portal. While plans load, `PlanGridSkeleton` is shown. `SubscriptionPricing` groups plans by offered billing interval (`toPricingIntervals`: Monthly, then Yearly, then others in backend order) and maps each into `public-ui` plan cards (`toPricePlan` with that interval), rendering ui-core `EmptyState`/`ErrorState` for empty and unavailable results. With more than one interval, `PricingIntervals` shows a Monthly/Yearly segmented switch; each interval lists only the plans that offer it, Monthly first. A single interval shows the cards alone. Plans offering no price are skipped. Prices are formatted as actual amounts with `formatMoney`, and the CTA links to `{NEXT_PUBLIC_USER_PORTAL_URL}/billing/checkout?planId={id}&billingInterval={interval}`. API `description`/`features` win over local marketing copy. Optional marketing copy lives in `planMarketing` in `site.ts`, keyed by plan `code`; it never supplies prices, currencies, intervals, or entitlements, and it is empty by default.

The checkout route is protected by the User Portal proxy, so an unauthenticated visitor is redirected to `/sign-in?returnTo=/billing/checkout?planId=...` by the existing `createSignInRedirectUrl` mechanism. `safeSignInDestination` keeps only same-origin relative paths. The sign-in page's register link, the registration form's sign-in links, and the registration → email confirmation redirect all carry the validated `returnTo` (`createRegistrationHref`, `createSignInHref`, `createEmailConfirmationDestination`), so a selected plan survives sign-in, registration, email confirmation, two-factor, and passkey setup.

## Checkout

`/billing/checkout?planId={id}` validates the id format and otherwise shows a plan picker (also the "back to plans" path inside the User Portal). `CheckoutView` finds the plan in the backend plan list, discovers eligible providers for that plan and owner type, and lets the user choose a billing interval (shown only when the plan offers more than one), a provider, and auto-renewal. The interval comes from the explicit choice, then a `billingInterval` query value the plan offers, then the remembered attempt, then the plan default; unoffered values are ignored, and a plan with no prices falls back to the plan picker. The BFF forwards `billingInterval` and rejects purchases without one. Providers whose payment method this portal cannot complete (currently `Card`) are listed but disabled. The amount and currency are never user input.

### Idempotency-key lifecycle

`lib/checkout-attempt.ts` keeps one logical checkout attempt in `localStorage` (`user-portal.subscription-checkout`): plan, provider, owner type, auto-renew, idempotency key, creation time, and, once accepted, the purchase id. It holds no credentials and is navigation/retry state only; the backend only returns a purchase to its owner. Using `localStorage` lets a hosted checkout return in a new tab, or after the original tab was closed, and still find its purchase. `useRememberedCheckoutAttempt` listens for `storage` events so open tabs stay in sync.

- `resolveCheckoutAttempt` reuses the stored key when the selection is identical and the attempt is not settled; any changed field (plan, interval, provider, owner type, auto-renewal) creates a new UUID. Attempts stored without an interval are discarded.
- `createCheckoutSubmitter` ignores submissions while one is in flight (usability only; the backend enforces idempotency), stores the attempt before sending, and records the purchase id on success. An exact replay returns the original purchase, which the UI continues with.
- Because every tab shares the record, the submitter also keeps an attempt whose outcome is unknown (sent, no purchase id yet) in memory. A retry in that tab replays its own key even if another tab has started a different checkout since, and a rejection only removes the stored attempt if it still has the rejected key (`store.discard(key)`). Two tabs submitting the same selection share one key, so they cannot create two purchases.
- Network failures, timeouts, 5xx, 401, and 429 keep the key so a retry replays the same request. Definitive rejections (400, 403, 404, 409) discard the attempt so the next deliberate submission gets a new key. A `409` is shown as a conflict with an existing subscription or earlier checkout.
- After the backend reports a settled purchase, the status page marks the attempt settled; its key is never reused. Attempts older than 24 hours are discarded. Logout clears the attempt.
- An interrupted, unsettled attempt for the same plan restores its selection on the checkout page and links to its status before the user pays again. Submitting the same selection replays the same key, so the backend returns the original purchase (and its payment link) rather than creating another.
- A settled attempt for the same plan (for example after "Return to checkout" from a cancelled payment) only pre-selects its provider and auto-renew choice; submitting it creates a new attempt and key.
- `autoRenew` is the customer's persisted preference and is sent unchanged. The selected provider's `supportsRecurringPayments` flag describes only whether that checkout method supports recurring charges. The toggle and order summary say that renewal was requested but still requires a supported payment method and valid recurring authorization; the frontend has no contract that proves such an authorization exists.

### Payment instructions and hosted checkout

`checkoutOutcomeFor` maps the purchase response:

- `PaymentLink`: navigate only to `instructionFields.paymentLink`, and only if it is an absolute `https:` URL without credentials (`safePaymentLink`).
  - `submitAndFollowCheckout` navigates once from the submit handler, not from a render effect, so re-renders cannot repeat it. Ignored duplicate submissions and failures never navigate.
  - While the browser leaves, `ProviderRedirect` shows "Taking you to {provider}" with no merchant reference, status link, or polling.
  - A "Continue to {provider}" link to the same backend URL appears only after 4 seconds, as a fallback.
  - A missing or unsafe link is treated as `unsupported`, with a "couldn't open the checkout page" message, the reference, and a status link.
- `BankTransfer`: render the documented `bankName`, `accountName`, `accountNumber`, and `providerReference` fields, the plan amount, expiry, and merchant reference, with a link to the status page.
- Anything else, or an invalid link: show a "cannot be completed in this portal" message with the reference and a status link. No provider URL is constructed.

### Return from hosted checkout

Bachs checkout sessions carry two optional redirect fields, `success_url` and `cancel_url`. For subscription purchases the backend fills them from intent-specific configuration and appends the persisted `purchaseId`; the purchase API does not accept return URLs and the frontend never constructs or overrides them. Set the subscription destinations per environment to the User Portal origin:

```text
Payments__Bachs__ReturnUrls__SubscriptionPurchase__SuccessUrl=https://<user-portal-origin>/billing/checkout/success
Payments__Bachs__ReturnUrls__SubscriptionPurchase__CancelUrl=https://<user-portal-origin>/billing/checkout/cancelled
```

Bachs rejects localhost and private-network redirect URLs, so local end-to-end returns need a public tunnel to the User Portal.

`/billing/checkout/success`, `/billing/checkout/cancelled`, and the hint-free `/billing/checkout/return` all render `PaymentReturn` (`app/billing/checkout/payment-return.tsx`). It:

1. Validates exactly one `purchaseId` query value at the page boundary. A valid explicit id is primary; when it is absent, a valid remembered purchase for the portal owner type is the fallback. Empty, malformed, or repeated values show a recoverable invalid-link state and never fall back to another remembered purchase.
2. Uses remembered checkout data only when its purchase id matches the resolved id. Matching data may supply the optional plan name, interval, and plan-specific retry; unrelated data is neither displayed nor modified. A valid URL id therefore works with unavailable, cleared, expired, cross-browser, or overwritten storage.
3. Reads the authoritative owner-scoped status with `useSubscriptionPurchaseStatus` (same polling policy as below; the hook invalidates the owner's current subscription and billing history once the purchase is terminal). A terminal outcome marks only a matching remembered attempt settled; a `404` forgets only a matching remembered purchase. Nothing on a return route creates a purchase.
4. Maps status plus the route hint with `resolvePaymentReturnView` (`lib/payment-return.ts`). The hint only changes wording; it never overrides the backend:

| Backend status                                 | Success / return route         | Cancelled route                                         |
| ---------------------------------------------- | ------------------------------ | ------------------------------------------------------- |
| `SubscriptionActive`, `SubscriptionScheduled`  | "Payment successful"           | "Payment successful" (URL replaced with `/success`)     |
| `PaymentSucceededFulfillmentPending`           | "Activating your subscription" | same                                                    |
| `PurchaseInitiated`, `PaymentPending`          | "Confirming your payment"      | "Payment not completed" (checkout can still be resumed) |
| `PaymentCancelled`                             | URL replaced with `/cancelled` | "Payment cancelled"                                     |
| `PaymentFailed`                                | "Payment failed"               | "Payment failed"                                        |
| `PaymentExpired`                               | "Payment expired"              | same                                                    |
| `PaymentUnderpaid`, `FulfillmentBlocked`       | Needs attention + support      | same                                                    |
| `SubscriptionCancelled`, `SubscriptionExpired` | Subscription has since ended   | same                                                    |
| unknown                                        | Confirming; "Check again"      | same                                                    |

`canonicalPaymentReturnRoute` replaces the URL for a backend-confirmed success or cancellation and carries only the validated `purchaseId`, so the same purchase remains selected without forwarding arbitrary provider parameters. When storage supplied the id, it also normalizes an already matching return URL to include that id; the next URL-backed render stays put. A polling timeout keeps the waiting state with "Check again" and states that it is not a failure. Definitive `401`, `403`, and `404` status reads suppress cached purchase details and any cached terminal settlement or canonical navigation; recoverable network and `5xx` refresh failures keep the last confirmed state. Terminal unsuccessful purchases link to the matching plan checkout when metadata exists, or generic checkout otherwise; a pending unmatched purchase prioritizes status refresh and Billing rather than a new payment. Navigation never purchases by itself.

Session recovery uses the existing proxy: an expired access token is refreshed; without a valid session the proxy redirects to `/sign-in?returnTo=/billing/checkout/success?purchaseId=…`, `safeSignInDestination` keeps only same-origin paths and preserves the validated internal query string, and after sign-in the route re-queries the owner-scoped backend purchase.

The result pages share `PaymentResultCard` and `PaymentResultSummary` (`payment-result.tsx`). Amount, currency, reference, provider, method, and status come from the purchase-status response. Plan name and interval come from the backend plan list only when matching remembered metadata exists (the status response has neither) and otherwise are omitted.

## Purchase status and polling

`/billing/purchases/{purchaseId}` uses `useSubscriptionPurchaseStatus`. Its `refetchInterval` polls every 3 seconds only while the backend's `shouldContinuePolling` is true and stops after 40 successful reads or after a failed read (`nextPurchaseStatusPoll`). `pollingExhausted` reports a still-pending purchase at the bound; the page then shows a processing message ("this does not mean it failed") and a manual "Check again" button. A recoverable network or `5xx` status read keeps the last confirmed state and offers a manual retry. A definitive `401`, `403`, or `404` suppresses cached details; it never starts a payment.

`describePurchaseStatus` maps normalized statuses to presentation:

| Status                                            | Presentation                                                                                                                         |
| ------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| `PurchaseInitiated`, `PaymentPending`             | Waiting for payment (polling)                                                                                                        |
| `PaymentSucceededFulfillmentPending`              | Payment received, activation in progress (polling)                                                                                   |
| `SubscriptionActive`, `SubscriptionScheduled`     | Success; link to billing                                                                                                             |
| `PaymentFailed`/`Cancelled`/`Expired`/`Underpaid` | Unsuccessful payment; matching-plan checkout when context exists, generic checkout otherwise (underpayment remains support-oriented) |
| `SubscriptionCancelled`, `SubscriptionExpired`    | The purchase's subscription has since ended                                                                                          |
| `FulfillmentBlocked`                              | Needs attention; support contact; explicitly not a payment failure                                                                   |
| anything else (for example `SubscriptionPending`) | Confirming; manual "Check again"                                                                                                     |

`isTerminal` only means polling has finished for this purchase; it is not read as loss of entitlement.

## Billing page

`/billing` (in the User Portal navigation) is the unified subscription entry point. `BillingOverview` (client) reads the owner's current subscription and selects one of three layouts. All rendering decisions live in `lib/billing-view.ts` (`resolveBillingView`, `resolvePlanLayout`, `resolveBillingHistoryPlacement`) so they are tested without rendering.

### Subscription state

| `GET /subscriptions/current` result                               | View           | Main content                                     |
| ----------------------------------------------------------------- | -------------- | ------------------------------------------------ |
| Loading                                                           | `loading`      | Skeleton; never a "no subscription" state        |
| Network, `401`, `403`, `5xx`                                      | `error`        | Error alert with retry; plans are not offered    |
| `404` (mapped to `null`)                                          | `discovery`    | Plans (and history per the rules below)          |
| `lifecycleStatus` `Pending`                                       | `pending`      | Processing/recovery card, history when it exists |
| `Active`, `PastDue`, cancellation scheduled, `Scheduled`, unknown | `subscription` | Current subscription card, then billing history  |
| `Cancelled`/`Expired` (not returned today; defensive)             | `discovery`    | "Ended" banner from that response, then plans    |

The backend returns only `Pending` or `Active` subscriptions from the current endpoint (Active first); ended subscriptions answer `404`, so the customer may buy again. A cancellation scheduled for period end is still an active entitlement and keeps the subscription view. Unknown lifecycle values are treated as an entitlement, never as permission to purchase. Plans are fetched only in the discovery view.

The pending card never links to checkout (the backend reserves the entitlement and rejects a conflicting purchase with `409`). It offers "View payment status" when this browser's remembered, unsettled checkout attempt is for the same plan, a "Check again" refetch, and a support contact.

### Plan layouts

`SubscriptionPlanGrid` renders backend plans in order, without filtering. One plan uses a centered card (`max-w-md`); two use two equal columns from `md`; three or more use the expanded grid (one column on mobile, two on tablet, three from `xl`, wrapping into more rows). Every layout uses the same pricing card (reference `.card.plan`): name, description, formatted price, cadence, "Billed monthly/yearly", a "Choose plan" link to `/billing/checkout?planId={id}&billingInterval={interval}`, and a feature checklist. In discovery a "No active subscription" banner (or the ended banner above) precedes a "Plans" heading. When the plans offer more than one interval, a Monthly/Yearly segment (default Monthly, native radios) beside the heading picks the price each card shows; a plan that does not offer the selected interval shows its own default; selection never starts a purchase. The checkout page's plan picker reuses the same grid.

All card content comes from `GET /subscription-plans`. `planCardContent` trims the backend `description` and `features` and drops blanks; when the backend sends none, the card omits them rather than substituting local copy. There is no tier pill or recommendation highlight because the API does not provide one.

### Billing-history visibility

| State                         | History                                                                  |
| ----------------------------- | ------------------------------------------------------------------------ |
| Subscription view             | Always inline (empty message when there are no records)                  |
| Pending                       | Inline when records exist                                                |
| Discovery, no records         | Hidden (no empty table)                                                  |
| Discovery, records, 0–2 plans | Inline below the plans                                                   |
| Discovery, records, 3+ plans  | Hidden from the page; "View billing history" links to `/billing/history` |

Independently of these rules, the page head always carries a "Billing history" link (reference `page-head`), and the inline card links "View all" to `/billing/history`. `/billing/history` renders the same `BillingHistoryCard` with its own cursor URL, so past payments remain reachable after a subscription is cancelled or expires. The discovery view reads the first history cursor through the same query key the table uses, so no extra request is made.

### Current subscription card

The card (reference `UserBilling-*`) shows plan name, a status badge from `lifecycleStatus` (raw `status` preserved in `data-subscription-status`), an interval chip, a one-line summary (price per cadence and "automatic renewal requested" with the backend next billing date, or the access end when cancelling; `lib/billing-presentation.ts`), the current period with a decorative progress bar (drawn after hydration from the backend boundaries), then next billing date (only when auto-renewing and not cancelling), auto-renewal, and, when cancelling, the effective and requested cancellation dates. This wording records the preference without claiming a usable recurring authorization. `currentPeriodEndUtc`, `nextBillingAtUtc`, and `cancellationEffectiveAtUtc` are displayed separately and never derived from the interval. `PastDue` shows a renewal alert; a scheduled cancellation shows the access end date. The reference's "Keep subscription", "Pay now", "Resume payment" and saved-card sentence are not rendered (no backend operations or fields).

There is no "Upgrade plan" action: the customer API has no plan-change endpoint, and buying a second plan against an active entitlement is rejected. The card says plan changes are not available yet and that the customer can cancel at period end and choose a new plan afterwards.

### Billing history table

History is server-paginated with opaque `cursor`/`limit` requests (limit 20), nullable `nextCursor`, the shared `CursorPager`, and `DataTable`; no authoritative record count is displayed. The original seven fields remain on every viewport: date (paid date, or created date marked "Not paid"), plan, billing period (backend boundaries, or "—"), amount (right-aligned), payment status, provider, and merchant reference. A documents field adds View invoice and View receipt actions only when the corresponding nullable backend id exists. A completed payment without one or both references uses neutral per-document availability wording; a failed renewal can link its existing invoice without showing a receipt. Links never use payment, subscription or document-number values. Below `md` each row stacks into a labelled block (`mobileLayout="stack"`, OD-02). There is still no status filter, CSV export, refund action or fabricated count.

Amounts are actual decimal currency amounts (NGN 1,500.50 is `1500.50`; backend PR #115) and are never rescaled. They are formatted everywhere with `formatMoney` from `@template/ui-core`, which formats the decimal string exactly through `Intl` with the currency's display precision. Dates use `formatBillingDate` (`en-US`, medium date style) in the browser's time zone.

## Invoices and receipts

Trello FE-UI-018 implemented the `5-invoices-and-receipts` designs (revision `ad9386e`). CAF-FE-029 connects the Admin Portal routes; CAF-FE-031 connects the authenticated User Portal routes to the customer endpoints.

- **Shared sheet.** `BillingDocument` (`@template/dashboard-ui/documents`) renders a printable document from already-formatted text: brand and issuer, title, number and status badge, an optional highlight, parties, a facts strip, line items (quantity and unit-price columns only when supplied; stacked on phones), totals, a toned notice and footer lines. It never formats money or dates and omits anything it is not given. It sits in the `theme-light` token scope from `@template/ui-core/theme.css`, so the paper is light in both themes and in print.
- **User Portal (live, CAF-FE-031).** `@template/api-client/financial-documents` owns the four handwritten customer GET operations; `@template/api-react/financial-documents` scopes every key by billing owner and keeps the previous cursor page visible while navigation loads. Same-origin BFF routes under `/api/billing/{invoices,receipts}` force the configured Stakeholder owner, forward the authenticated session and tenant header, validate the allowlisted filters, and answer `no-store, private`. `/billing/invoices` supports backend status and issue-date filters; `/billing/receipts` sends separate `SubscriptionPurchase` or `SubscriptionRenewal` requests so wallet receipts never enter a page. Detail adapters use immutable snapshots, backend `displayStatus`, authoritative decimal totals, payment availability, settlement and optional related-document references. A direct wallet receipt is presented as not found. Print calls the browser. Email PDF is available for eligible live documents.
- **Admin Portal (live, CAF-FE-029).** `apps/admin-portal/src/features/admin-invoices` serves `/invoices`, `/invoices/{invoiceId}` and `/invoices/{invoiceId}/receipt` through the financial-document module with `GET /api/v1/admin/invoices`, `/admin/invoices/{invoiceId}`, `/admin/receipts` and `/admin/receipts/{receiptId}` through `@template/api-client/admin-financial-documents`, four no-store BFF routes with strict query parsing, and `@template/api-react/admin-financial-documents`. The list has Load More (cursor pages), URL-held status (backend names, including Draft; `Issued` is not shown as "Due"), number, customer, currency, source, sort and issue-date filters, and a safe `returnTo`. Searches debounce into the URL without remounting the list, so inputs keep focus. A custom issue-date range is edited locally and applied with Apply once valid; for drafts the issue-date filter does not apply and the kept choice returns with another status; KPI tiles show an unavailable state because the portal does not consume the summary endpoint. The detail tolerates draft invoices with no number, issue date or snapshots (watermarked "DRAFT — NOT AN ISSUED INVOICE" in print), separates settlement from payment availability, shows only real milestones, and keeps Issue, Resend and list Export disabled. The receipt is read by its own id from `invoice.receipt.id` and shown only when it matches the invoice (response ids, tenant, billing account, currency, settlement payment and, when present, the backlink; a missing backlink is accepted because issuance is asynchronous), with a "not issued yet" state while linkage is pending. Payment availability labels describe the collection mechanism, never a completed collection. Navigation requires `financial-documents.read`. See the OKF `admin-financial-documents` concept.
- **Admin invoice summary.** GET /api/v1/admin/invoices/summary requires financial-documents.read. Optional tenantId, currencyCode and half-open issuedFromUtc/issuedToUtc bounds yield invoiceCount, invoiced, collected, outstanding and overdue per currency with currencyDecimalPlaces. All four tile amounts exist, but the summary cannot mirror every list filter (status, customer, number or source). No frontend operation, hook or BFF consumes it. Tiles stay unavailable and never total cursor pages. The separate admin receipts list has a client, hook and BFF. The linked receipt page uses only the detail read.
- **Print.** Browser print CSS, scoped to pages that contain the sheet (`data-print-paper`): `DashboardShell` then hides its sidebar, drawer, top bar and tab bar and drops the content offset and padding, and `theme.css` prints the page on light paper; other pages print as before. The screens hide back links, headers, actions and side cards; the sheet drops its card frame, fills the printable width (no forced paper size), repeats the line-item header on each page and keeps rows, totals and the footer whole. There is no print route; browser Print is distinct from the backend asynchronous PDF workflow.
- **Isolation.** Preview fixtures remain test-only and never back a failed live read. Customer operations use no `/api/v1/admin/*` endpoint, permission or cache key. Invoice and receipt caches are separated by billing owner. Wallet functionality remains out of scope.

### Final list contracts for live integration

Backend PRs #114, #115 and #118 define the four customer/admin list endpoints. They accept `cursor` and `limit` (default 20, maximum 100) and return `items` plus nullable `nextCursor`; there is no page, page size or total count. Cursors are opaque and tied to their filters/sort; a rejected or empty continuation page recovers to the first page rather than retrying the cursor. Amounts are actual decimal currency amounts and are never rescaled. Both the admin (CAF-FE-029) and customer (CAF-FE-031) endpoints are connected.

### Remaining gaps

- User Portal: customer-initiated invoice payment and resend remain unsupported. Subscription receipts may temporarily lack an invoice reference or breakdown while issuance completes.
- Admin Portal: no integrated KPI aggregates, CSV export, resend or manual issuance operations, and no complete change history; the screens show these as unavailable or disabled rather than fabricating them.

## Cancellation at period end

When raw `status` is `Active` and `cancelAtPeriodEnd` is false, the current subscription card offers "Cancel at period end". A confirmation modal explains that the subscription will not renew, access continues until the current period end returned by the backend, and no refund is issued. Confirming calls the mutation (guarded against repeated submission), then shows `entitledUntilUtc` from the response and hides the action immediately; the invalidated current subscription refreshes into the "Cancellation scheduled" state, which no longer offers the action. Immediate cancellation, resume, upgrade, downgrade, proration, and refunds are not implemented because the customer API does not support them.

## Admin plans and subscriptions (CAF-FE-014, CAF-FE-015)

The Admin Portal manages plans at `/plans` and subscriptions at
`/subscriptions` and `/subscriptions/[subscriptionId]`. Contracts were verified
against backend revision `a4d3274a732e2f2604ae5cb498a7e32954670c0c`. The
browser calls same-origin BFF routes under `app/api/v1/admin/`. These routes
allowlist and re-validate every parameter and body field, and only the server
client reaches the backend. `@template/api-client/admin-subscription-plans`
and `@template/api-client/admin-subscriptions` hold the handwritten
contracts. The matching `@template/api-react` modules hold the hooks.

| Operation                                                | Permission                   | Step-up operation                      |
| -------------------------------------------------------- | ---------------------------- | -------------------------------------- |
| `GET /api/v1/admin/subscription-plans?IsActive=`         | `subscriptions.read`         | —                                      |
| `POST /api/v1/admin/subscription-plans`                  | `subscriptions.plans.manage` | `CreateSubscriptionPlan`               |
| `PUT /api/v1/admin/subscription-plans/{id}`              | `subscriptions.plans.manage` | `UpdateSubscriptionPlan`               |
| `PUT /api/v1/admin/subscription-plans/{id}/activation`   | `subscriptions.plans.manage` | `SetSubscriptionPlanActivation`        |
| `GET /api/v1/admin/subscriptions`                        | `subscriptions.read`         | —                                      |
| `GET /api/v1/admin/subscriptions/{id}?HistoryLimit=`     | `subscriptions.read`         | —                                      |
| `POST …/{id}/immediate-cancellation`                     | `subscriptions.manage`       | `CancelSubscriptionImmediately`        |
| `POST …/{id}/cancellation-at-period-end`                 | `subscriptions.manage`       | `CancelSubscriptionAtPeriodEnd`        |
| `POST …/{id}/purchase-fulfillment-retries` (returns 202) | `subscriptions.manage`       | `RetrySubscriptionPurchaseFulfillment` |

- **Step-up.** Every write uses the shared `withAdminStepUp` helper
  (`apps/admin-portal/src/lib/admin-step-up.ts`). The browser sends a fresh
  authenticator code in `X-Admin-Step-Up-Code` next to the exact backend body.
  The BFF verifies the code for the operation and the exact method, path and
  body. It then attaches the single-use `X-Step-Up-Authorization` proof to one
  backend request. The code and proof are never logged, cached, put in URLs or
  returned. Mutations use `retry: false`; a new attempt needs a new code.
  Plan writes and cancellations require an audit reason (at most 1,000
  characters). The fulfillment retry reason is optional. Writes and
  cancellations carry the subscription's `tenantId` from the detail read.
- **Money.** Plan prices are actual decimal amounts of the plan's single
  currency (NGN 1,500.50 is `1500.50`), one per offered interval (`Monthly`,
  `Yearly`). The editor parses typed amounts exactly with `parseMoneyInput`,
  without floating point, against the currency directory's `decimalPlaces`
  (unknown precision blocks the price; excess decimals are rejected, never
  rounded) and sends each price as an exact JSON number. Amounts with more
  than 15 significant digits are rejected because a JSON number could not
  carry them exactly; the BFF re-checks this and the backend enforces the
  currency's precision. The currency is fixed after creation.
- **Subscriptions list.** Filters are `Status`, `PlanId`,
  `BillingAccountOwnerType` and `AutoRenew`. Paging uses the opaque
  `nextCursor` ("Load more", `Limit` 20). The reference search box is disabled
  with a reason, because the backend has no search parameter. Owner and
  tenant are shown exactly as returned.
- **Subscription detail.** The latest period gives the interval and price. An
  allocation's nominal price is never shown as a charge. Fulfillment comes from
  the purchase record, and retry is offered only when it is `Blocked`. A `202`
  retry reads as "requested", not as done. Cancel actions are offered for
  `Active` or `Scheduled`; the backend decides the transition, and a `409`
  stays in the dialog.
- **Gaps.** The currency directory supplies precision. Plan currency options come
  from existing plans and creation is disabled when no plan exists. The backend
  has no subscriber counts, subscription search, reactivation, refund, admin
  lifetime totals or saved payment method. The UI shows these as "Not
  available" or omits them; it never estimates them.
- **Admin MFA.** Step-up needs an MFA-enrolled administrator. Admin sign-in
  completes the two-factor challenge (CAF-FE-019), so such an administrator
  can sign in and pass step-up. An administrator without an enrolled
  authenticator fails step-up with `mfa_enrollment_required`; the dialog
  links to the Admin Portal `/security` page, where they enroll one.
- **Allocation (CAF-FE-016).** `/subscriptions/allocate` is live on
  `POST api/v1/admin/subscriptions/allocations` (`subscriptions.allocate`,
  step-up operation `admin.subscriptions.allocate`). The tenant picker
  searches the read-only tenant directory `GET api/v1/admin/tenants`
  (`tenants.read` or `subscriptions.allocate`, cursor-paged, name search). For a user owner,
  the admin user directory is searched with `TenantId` (`users.read`) and the
  user's `stakeholder.stakeholderId` is sent, never the sign-in `userId`;
  accounts without a stakeholder in that tenant are not offered. Only active
  plans and the intervals their prices list can be chosen. Start and end are
  optional UTC days (`T00:00:00Z`): no start means "now" (a past start is
  rejected), no end means one billing interval, set by the backend.
  `autoRenew` is always `false` and the source is always `AdminAllocation`.
  The browser keeps one UUID `idempotencyKey` per confirmed request, reused
  for an unchanged retry (network or verification failure) and replaced when
  any field changes; every retry needs a fresh code. The BFF validates and
  allowlists the body, binds the proof to that exact body and returns the
  backend's `201` (created) or `200` (idempotent replay); the transport's
  `onResponse` hook exposes that status. Success opens
  `/subscriptions/{subscriptionId}?allocation=created|replayed`. A `403`
  from the tenant directory hides the list's Allocate action and shows the
  forbidden page; a `403` from user search still allows tenant allocations.
  Allocation failures carry stable problem codes
  (`subscription_plan_not_found`, `billing_account_owner_not_found`,
  `subscription_plan_inactive`, `owner_tenant_mismatch`,
  `subscription_entitlement_conflict`, `idempotency_key_reused`), each with its
  own copy; the `404`, `409` and `422` status copy, naming every cause the
  status covers, remains the fallback for unknown codes.
- **Invoices and receipts.** Live since CAF-FE-029 (see "Invoices and receipts" above).

## Known backend gaps and limitations

- Purchase conflicts now carry stable codes (`idempotency_key_reused`, `subscription_entitlement_conflict`), and checkout shows a message for each; the combined `409` message remains the fallback for an unknown code. `422` (`subscription_plan_inactive`, `owner_tenant_mismatch`) is a definitive rejection that discards the attempt.
- There is no customer plan-change endpoint (upgrade, downgrade, proration), so the Billing page offers no "Upgrade plan" action. Adding one requires a backend operation that changes the plan of the current entitlement; the frontend must not emulate it with a second purchase.
- Plans expose no tier label or recommendation flag, so cards show neither. The frontend still accepts the legacy single `price`/`billingInterval` plan shape alongside `prices`.
- `GET /subscriptions/current` returns `404` once a subscription is cancelled or expired, so the Billing page cannot show the ended plan; billing history remains the record of past subscriptions.
- The backend does not currently restrict which tenant users may act for a `Tenant` billing account; the User Portal uses `Stakeholder` only.
- Bachs subscription return correlation is resolved: the backend uses `Payments:Bachs:ReturnUrls:SubscriptionPurchase:SuccessUrl` and `CancelUrl` and appends `purchaseId`. Deployment still must configure public environment-specific destinations and provider credentials/webhooks; the identifier remains only a lookup key and owner-scoped status returns `404` for another owner.
- A cancelled Bachs checkout is verified as `PaymentStatus.Failed` (`provider_reported_cancelled` in `BachsPaymentProviderService.VerifyPaymentAsync`), never `Cancelled`, and only by reconciliation: the webhook subscribes to `collection.*` and `checkout.expired`, not to a cancellation event. After a cancel redirect the backend usually still reports `PaymentPending` until reconciliation or checkout expiry, so the cancelled route shows "Payment not completed". Proposed: map provider cancellation to `PaymentStatus.Cancelled` and subscribe to a Bachs checkout-cancelled event if one exists.
- `Card` instruction fields are undocumented, so card-method providers are shown but cannot be selected.
- Billing-history rows carry no `purchaseId`, but they now carry nullable authoritative invoice and receipt ids/numbers. The live User Portal links only those ids; a successful row without a reference reports that issuance is pending. There is still no status filter parameter or CSV export endpoint.
- The purchase-status response has no event list; the purchase detail timeline shows only `paymentCompletedAtUtc`, `fulfilledAtUtc` and `fulfillmentBlockedAtUtc`. Creation and redirect events need a backend events field.
- Plans have no backend feature/entitlement list; the pricing page shows no feature bullets unless marketing copy is configured.
- The backend accepts `autoRenew: true` for a provider whose `supportsRecurringPayments` is false (no validation in `PurchaseSubscriptionHandler`). The UI warns and does not promise renewal, but does not change the submitted choice.
- Checkout retry metadata works across tabs of the same browser (`localStorage`) for 24 hours. A backend-appended purchase id makes authoritative return status recoverable in another browser or device, but plan name/interval and plan-specific retry remain unavailable there because purchase status does not expose them.
- The remembered attempt is cleared on explicit logout but not when a session simply expires. If a different user then signs in on the same browser, the checkout page may link to the previous user's purchase; the backend answers `404` for it, so no data is exposed.
- Browser-component tests execute canonical return navigation effects; a live provider journey still requires a configured public environment and must not be inferred from mocked tests.

---

[Previous: CI/CD and deployment](10-ci-cd-and-deployment.md) · [Architecture index](README.md)

## Email PDF

Print opens the browser print dialog. Email PDF requests a private document for the signed-in requester’s verified email. No address or body is sent. Numbered non-draft invoices qualify regardless of payment. Admin receipts must pass the existing invoice relationship checks.

| Access | Invoice POST                                | Receipt POST                                |
| ------ | ------------------------------------------- | ------------------------------------------- |
| Owner  | `/api/v1/invoices/{invoiceId}/export`       | `/api/v1/receipts/{receiptId}/export`       |
| Admin  | `/api/v1/admin/invoices/{invoiceId}/export` | `/api/v1/admin/receipts/{receiptId}/export` |

The customer BFF uses `/api/billing` and rereads the receipt to enforce subscription purchases and renewals. Admin uses `/api/v1/admin` and requires `financial-documents.read` without step-up. The server controls tenant headers. The backend resolves document scope independently of the administrator’s tenant.

Confirmation locks immediately and sends a UUID `Idempotency-Key`. Retry uncertain outcomes with the same key. A conflict requires an explicit new request. A 422 requires email verification. Respect rate limits and sign in again if session restoration fails. HTTP 202 returns `exportId` and `status`. Only Pending and Processing announce a queued request. Failed and Expired require a new request. A Completed replay links to status.

Each portal keeps unresolved keys in memory for its authenticated session and configured tenant. The first confirmation creates a UUID per document kind and ID. Concurrent views share one in-flight guard. Closing the dialog, navigating away, aborting locally, losing a response, receiving an invalid 202 or refreshing tokens preserves the key for an explicit retry. A validated 202 or explicit cancellation of a confirmed key conflict retires it. The next confirmation creates a new UUID. Session termination and new authentication clear the registry and abort active requests. Full reloads and separate tabs do not share this memory.

Both portals use `InvoicePdf` and `ReceiptPdf`. The backend stores the original customer or administrative access context, sends the appropriate portal email link and rechecks requester identity, current access, tenant membership and ownership where applicable, permissions and expiry. Status omits that context. Type checks alone cannot enforce strict portal separation for PDFs. That would require a backend contract change. The User Portal explicitly excludes `AdministrativeAudit`.

Deploy authenticated `/exports/{exportId}` redemption before enabling customer requests. Drain old instances before exposing the action. Verify both portal base URLs for English and French ExportReady emails. Sign-in preserves the local destination. Both portals use GET `/api/v1/exports/{exportId}` and its `/download` suffix via private, uncached BFF routes. Only Pending and Processing poll every five seconds. Completed revalidates on expiry. The BFF checks type again before download and the backend rechecks identity, ownership and permission. Unknown types and statuses cannot download. A 409 refreshes status and 403, 404 or 410 suppress stale downloads. A validated HTTPS redirect sends the browser directly to storage without caching signed URLs or proxying file bytes.
