# Screen and action API contract matrix (FE-UI-017)

[Design system index](README.md) · [Documentation index](../README.md)

This is the readable summary of [`api-contract-matrix.json`](./api-contract-matrix.json). The JSON file is canonical. It maps every logical screen in [`screen-inventory.json`](./screen-inventory.json) to its user actions, and maps each action to the backend contract that serves it, or records that no backend contract exists. Gaps, owners and ready-to-apply ticket text are in [`integration-handoff.md`](./integration-handoff.md).

FE-UI-017 changes documentation only. No application, package, OpenAPI, lockfile or CI file was changed.

## Baselines

| Source             | Revision                                                                                                    | How it was used                                                                                                                                     |
| ------------------ | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend           | `33e9cf7` (`origin/main` after PR #90)                                                                      | Pages, production compositions, BFF route handlers, handwritten `api-client` contracts/operations and `api-react` hooks                             |
| Backend            | `886954c8b7531782bd9697689bb6794ed77e7415`                                                                  | Static read of all controller action attributes/resolved routes, request/response records, authorization, export and notification source/tests/docs |
| Design             | `07d168592bc2f0ff795cb2432d1d20d3de74ff57`                                                                  | Current design-system checkout; historical per-screen references remain pinned to their recorded revisions                                          |
| Checked-in OpenAPI | `backendprojecttemplatewebapi.json` (OpenAPI 3.1.1, 113 method/path operations; backend baseline `0050486`) | Compared only. Not refreshed; CAF-FE-018 remains separate.                                                                                          |

Frontend source was rechecked at PR revision `793a39a67e0428b121f3e49ec6cf7c7906e3bb9d`. The backend was not run. Its OpenAPI document was not generated, and no endpoint was called. Every statement about the backend comes from source at the commit above. Declared status codes are the ones listed in `[ProducesResponseType]`. Where a controller declares none, the matrix says so instead of guessing.

## How to read the matrix

- **Screen IDs** are the stable IDs from the screen inventory. **Action IDs** are `<SCREEN-ID>.<verb-noun>`. **Shared actions** are `SHARED.<name>`, and screens point to them with `sharedActionRef` instead of repeating them. **Gap IDs** are `GAP-017-NNN`.
- `classification` describes the current frontend:
  - `live`: wired to a backend operation in a deployed route.
  - `partial`: wired, but incomplete or mismatched.
  - `mock-preview-only`: an isolated composition tested with fixtures.
  - `demo`: published with labelled sample data.
  - `unavailable`: disabled or omitted.
  - `local-static`: local UI, navigation, browser print or static content.
  - `unverified`: code exists, but its use could not be confirmed.
- `backendCapability` describes the backend:
  - `integrated` and `verified-integrated` also denote wired operations in the original integration records.
  - `verified-existing`: the endpoint is in source and a frontend operation calls it.
  - `verified-existing-not-integrated`: the endpoint is in source, but no frontend operation calls it yet. Treat these as proposed integrations.
  - `partial`, `missing`, `not-required`: as named.
- A field that does not apply is `{ "value": null, "reason": "…" }`, never a placeholder.
- Full endpoint details are recorded once, in `endpointCatalogue`: authorization, step-up operation, rate-limit policy, declared statuses and response record names, a source `file:line@commit`, whether the endpoint is in the checked-in OpenAPI, and the frontend contract operation where declared. Action evidence also covers direct helpers outside metadata. Actions refer to endpoints by key.

## Coverage

| Measure                                     | Count                                                                                                                                         |
| ------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- |
| Inventory screens mapped                    | **62 / 62**                                                                                                                                   |
| Actions                                     | **241** (230 on screens + 11 shared, 18 use `sharedActionRef`)                                                                                |
| Actions by classification                   | live 171 · local-static 37 · unavailable 25 · demo 4 · mock-preview-only 4                                                                    |
| Actions by backend capability               | verified-existing 93 · integrated 46 · not-required 47 · verified-integrated 23 · verified-existing-not-integrated 8 · missing 19 · partial 5 |
| Screens by overall classification           | live 45 · partial 3 · demo 3 · local-static 9 · mock-preview-only 2                                                                           |
| Backend controller actions at `886954c8`    | 120 (115 non-webhook + 5 provider webhooks), counted as one resolved HTTP method/route per controller action                                  |
| Non-webhook endpoints referenced            | **114 / 115** across `backend.endpoint` and `additionalEndpoints`, including unavailable actions                                              |
| Frontend handwritten operations             | 108 declarations / 107 distinct normalized method/path signatures; all match backend source                                                   |
| Frontend operations in checked-in OpenAPI   | 106 / 108 declarations (98.1%); 105 / 107 distinct signatures                                                                                 |
| Historical gap records by original severity | 26: blocker 2 · high 4 · medium 11 · low 9                                                                                                    |

The only unreferenced operation is `GET /api/v1/admin/receipts`. Its BFF, `listAdminReceipts` and `useAdminReceiptsList` exist. The receipt page reads one receipt by ID. Gap severities include resolved records. The 96 literal-path declarations (95 distinct) plus five payment and seven subscription analytics paths composed from base constants give 108 contract declarations and 107 normalized signatures. Two domains declare provider activation. All match backend source. OpenAPI contains 106 declarations and 105 distinct signatures. The imperative export download helper is outside contract metadata.

## Drift summary

| Comparison                                | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checked-in OpenAPI vs backend             | The reference has 113 operations. Current backend source has 120 actions: audit export changed from stale `GET` to `POST`, and export status/download, admin invoice summary plus four PDF requests were added. Thus 112 OpenAPI operations still match current source and the file covers 112/120 backend actions (93.3%). ([GAP-017-001](./integration-handoff.md#gap-017-001))                                                                                                                                   |
| Frontend operations vs checked-in OpenAPI | 106 of 108 declarations are represented. Only `POST /api/v1/admin/audit-logs/export` and `GET /api/v1/exports/{exportId}` are absent. Parameter names are normalized only within `{...}` and HTTP methods remain distinct.                                                                                                                                                                                                                                                                                          |
| Frontend operations vs backend            | The payment-provider directory and activation operation now match the backend, including optional reason and server-held step-up proof. The generic active-provider operation accepts the backend optional reason; there is still no UI because the backend exposes no non-payment-provider directory.                                                                                                                                                                                                              |
| Backend vs frontend operations            | The catalogue distinguishes backend availability from frontend integration. In particular, the four asynchronous PDF request endpoints exist but have no handwritten frontend operations, while filtered invoice CSV export has no backend endpoint.                                                                                                                                                                                                                                                                |
| BFF vs operations                         | Every authenticated User Portal operation goes through a same-origin BFF route. User Portal email/password registration also uses `POST /api/auth/registrations`; the exact shared `signUp` operation is rewritten while Google and passkey registration remain on their dedicated flows. Admin Portal Google sign-in is not a supported portal capability, so its unused BFF route was removed while the backend/shared-client capability remains ([GAP-017-022](./integration-handoff.md#gap-017-022), resolved). |
| Docs/inventory vs backend                 | Production routes and publication metadata now take precedence over historical design classifications. Plans, subscriptions, subscription detail and allocation are live; roles and system health retain deliberate demo boundaries.                                                                                                                                                                                                                                                                                |

## Admin dashboard traceability

`AdminDashboardLive` issues independent queries; each panel owns loading, error
and permission-unavailable state and never falls back to demo data. The 7d/30d/90d
controls send inclusive UTC `from`/`to`; 90d uses weekly intervals and the other
presets use daily intervals.

| Data source        | Backend / BFF                                       | Handwritten client                | React Query hook                  |
| ------------------ | --------------------------------------------------- | --------------------------------- | --------------------------------- |
| Registrations      | `GET /api/v1/admin/analytics/registrations`         | `getRegistrationAnalytics`        | `useRegistrationAnalytics`        |
| Active users       | `GET /api/v1/admin/analytics/active-users`          | `getActiveUserAnalytics`          | `useActiveUserAnalytics`          |
| Payment totals     | `GET /api/v1/admin/payments/analytics/summary`      | `getPaymentAnalyticsSummary`      | `usePaymentAnalyticsSummary`      |
| Payment chart      | `GET /api/v1/admin/payments/analytics/timeline`     | `getPaymentAnalyticsTimeline`     | `usePaymentAnalyticsTimeline`     |
| Subscription KPIs  | `GET /api/v1/admin/subscriptions/analytics/summary` | `getSubscriptionAnalyticsSummary` | `useSubscriptionAnalyticsSummary` |
| KYC queue          | `GET /api/v1/admin/kyc/summary`                     | `getAdminKycSummary`              | `useAdminKycSummary`              |
| Providers          | `GET /api/v1/payment-providers`                     | `listAdminPaymentProviders`       | `useAdminPaymentProviders`        |
| Currency precision | `GET /api/v1/reference-data/currencies`             | `getCurrencies`                   | `useCurrencies`                   |

Each browser request uses the same method/path under the authenticated Admin
Portal BFF. Exact route and source files are recorded on each JSON action. The
dashboard does not consume the subscription `/statuses` report. Currency
`decimalPlaces` controls display precision only; money is never rescaled or
aggregated across currencies. Provider `isActive` is administrative activation,
not a health signal.

## Authentication and security (B4)

- **Session architecture.** No regression was found. Access and refresh tokens are kept only in HttpOnly `__Host-` cookies. The BFFs return safe metadata. `API_BASE_URL` is private. Browser-direct calls go only to intentionally public operations such as countries, plans, email existence and the confirmation-code request; email/password registration uses the same-origin BFF. The browser never imports `@template/api-client/server`.
- **Refresh coordination.** One refresh runs per refresh token, and failed requests retry once. Domain 401 responses, such as `invalid_two_factor_code`, skip the refresh. Shared action: `SHARED.user-refresh-session`.
- **`returnTo`.** Destinations are validated by `safeSignInDestination` (`apps/user-portal/src/lib/sign-in.ts`). The public-path allowlist is `apps/user-portal/src/lib/public-paths.ts`.
- **Google.** The flow starts only when the user activates it. The flow token stays in an HttpOnly cookie. The four outcomes (authenticated, `two_factor_required`, `link_required`, registration) each map to `AUTH-*` actions.
- **MFA challenge vs session.** In the User Portal, no session cookie is set until `/api/auth/session/two-factor` succeeds. The Admin Portal follows the same pattern: the challenge stays in the HttpOnly `__Host-admin-two-factor-challenge` cookie, and admin role admission runs after `/api/auth/session/two-factor` succeeds. Administrators enroll an authenticator on the Admin Portal `/security` page ([GAP-017-003](./integration-handoff.md#gap-017-003), resolved).
- **Step-up MFA.** Sensitive admin mutations require `X-Step-Up-Authorization`, obtained from `POST /api/v1/authentication/security/step-up/verifications`. The proof is accepted with authenticator codes only, is bound to the user, session, operation and exact method, path, query and body, lasts two minutes and is consumed on first use. Each such mutation obtains it inside its BFF route through `withAdminStepUp`; the proof never reaches the browser, and the admin session fetch never replays a privileged write after a session refresh ([GAP-017-002](./integration-handoff.md#gap-017-002), resolved for live mutations).
- **Admin authorization.** Admission checks seeded administrative roles. `getCurrentPermissions` / `useCurrentPermissions` read `GET /api/v1/authentication/me/permissions` through the Admin BFF for navigation and panels. Backend policies still enforce access.
- **Passkeys.** The browser uses WebAuthn JSON wire shapes. Base64url conversion lives in `@template/api-client/browser`. Sign-in options and completion go through the BFF only, with a single-use flow cookie.
- **Session revocation.** Customers can revoke one session or all other sessions. A password-reset completion revokes all sessions on the backend (`CompletePasswordResetHandler.cs:59`) and returns no tokens.
- **Lockout, rate limits and enumeration.** The backend sends 423 for a lockout with no duration. Rate-limit policies cover sign-in, sign-up, email operations, password reset, refresh and two-factor. Email-existence checks enumerate by design. A password-reset request for an unknown email returns 404, and the BFF folds that into the accepted response ([GAP-017-020](./integration-handoff.md#gap-017-020), BE-DS-006).
- **Password reset.** The request body is `{email}`. The completion body is `{email, otp, password, confirmPassword}`. There is no standalone OTP verification endpoint, and none is used. Invalid, expired and used codes all return one 400 problem without a stable code. The backend returns no resend cooldown or expiry. The request BFF's accepted 202 body still differs between known emails (the backend message, "…a password reset OTP will be sent shortly.", `PasswordResetsController.cs:49`) and unknown emails (the BFF's fixed "…a password reset code will be sent shortly."), so the network response enumerates accounts even though the on-screen copy is identical ([GAP-017-027](./integration-handoff.md#gap-017-027), medium, frontend BFF: always return the fixed message).
- **AuthStates.** Real outcomes are mapped in `auth-feedback.ts` and `sign-in-feedback.ts`. Attempt counts and lockout durations are not supported and are recorded as gaps ([GAP-017-021](./integration-handoff.md#gap-017-021)).
- **Avatar.** The flow is create (BFF), then a direct storage `PUT` with the server-supplied method and headers and `credentials: "omit"`, with no app auth, tenant or correlation headers (`avatar-upload.ts:24-28`), then complete with the `uploadId` (BFF). The backend validates the upload at completion: 400 for expired or invalid, 409 if the upload changed.
- **Preferences and dashboard.** Theme is stored on the device. The backend preference API (`theme`, `language`) exists but is not used ([GAP-017-018](./integration-handoff.md#gap-017-018)). The dashboard tiles read profile, subscription, two-factor, passkeys, sessions and billing history. The wallet tile is unavailable.

## Commercial (B5)

- **Pricing, plans, checkout and return** are live. The backend is authoritative for price, currency (actual decimal amounts), interval, eligibility, payment link and status. The purchase call sends `Idempotency-Key`. Bachs uses intent-specific subscription return URLs and appends `purchaseId`; the frontend validates that lookup key, falls back to matching browser state only when it is absent, and reads the outcome only from owner-scoped purchase status. Canonical navigation preserves the id. Cache invalidation is scoped to the billing owner.
- **Document lists.** `/billing/invoices` and `/billing/receipts` call same-origin `/api/billing/invoices` and `/api/billing/receipts`. `listCustomerInvoices` / `useCustomerInvoicesList` and `listCustomerReceipts` / `useCustomerReceiptsList` read owner-scoped `GET /api/v1/invoices` and `GET /api/v1/receipts` with issue bounds, status or source and opaque cursors. These list actions sit with the corresponding document detail records. PDF requests and redemption remain pending.
- **Billing history** uses opaque `cursor`/`limit` pagination and returns `items`/`nextCursor`; there is no numbered page or total count. It has no status filter or export. Rows link to invoice and receipt detail only when the backend supplies authoritative document identifiers ([GAP-017-025](./integration-handoff.md#gap-017-025)).
- **Financial documents** are live for customer lists and details, the admin invoice list and detail, and linked admin receipt reads. Customer reads are owner-scoped; administrative reads require `financial-documents.read`. Lists use sort-aware opaque `cursor`/`limit`, and invoice and receipt identifiers are never interchangeable. Filtered invoice CSV export is unsupported and its list action stays disabled. Browser print is implemented locally. Four distinct backend requests create administrative/customer invoice/receipt PDFs asynchronously with a UUID idempotency key and `202 Accepted`; frontend request/redemption remains pending in [the separate PDF integration ticket](https://trello.com/c/zDdrGsHW). `ExportReady` links the eligible verified requester to authenticated status/download; it never carries a presigned storage URL. Email/resend and invoice payment remain unsupported ([GAP-017-016](./integration-handoff.md#gap-017-016)).
- **Wallet.** Transactions, top-up lookup and payment initiation exist on the backend, but there is no balance read model (BE-DS-005) and no customer list of providers. The initiate amount is a decimal with no idempotency key ([GAP-017-019](./integration-handoff.md#gap-017-019)).
- **Customer KYC.** CAF-FE-006 integrates status and start/resume/restart through authenticated BFF routes. The frontend navigates only to the backend-returned `verificationUrl`, re-reads authoritative state on `/verification`, and polls `Pending`/`InProgress` with a bounded budget. The provider return URL remains environment-specific backend configuration.

## Admin and public (B6)

- **Admin.** Backend endpoints now exist for the dashboard, users, roles assignment, sessions, KYC (read-only), payments, plans, subscriptions and allocation, analytics, audit/export, payment providers, and financial-document reads. Dashboard, users, KYC, payments, analytics, plans, subscriptions, allocation, audit/export, providers, invoices and receipts are live; genuinely unsupported routes retain deliberate demo compositions (see [`admin-demo-data-policy.md`](./admin-demo-data-policy.md)).
  - Opaque cursor/limit pagination covers users, audit, KYC, payments, subscriptions, analytics records and financial documents.
  - Analytics take `DateOnly` `from`/`to` and an `interval` (default `Day`).
  - Sensitive writes use request-bound step-up. Reason requirements vary by operation.
  - Roles and System Health are published demos. Tenant lookup supports allocation and analytics. Active session and either tenants.read or subscriptions.allocate for directory lookup. Only subscriptions.allocate authorizes allocation.
- **Admin billing (CAF-FE-013/014/015, backend `a4d3274a732e2f2604ae5cb498a7e32954670c0c`).**
  - Payment analytics: five reports under `payments.analytics.read`, one allowlisted BFF route, inclusive UTC `DateOnly` `From`/`To` (maximum 366 days). Amounts stay actual decimal amounts of one currency and are never combined.
  - Plans: list (`subscriptions.read`), create, update and activation (`subscriptions.plans.manage`; step-up `CreateSubscriptionPlan`, `UpdateSubscriptionPlan`, `SetSubscriptionPlanActivation`). Prices are actual decimal amounts per interval. The currency directory supplies precision. Existing plans supply currency choices. Subscriber counts are unavailable.
  - Subscriptions: list and detail (`subscriptions.read`), immediate cancellation, cancellation at period end and purchase fulfillment retry (`subscriptions.manage`; step-up `CancelSubscriptionImmediately`, `CancelSubscriptionAtPeriodEnd`, `RetrySubscriptionPurchaseFulfillment`). Filters are status, plan, owner type and renewal; there is no search or reactivation. A retry returns `202` and is shown as requested.
  - Every write goes through the shared `withAdminStepUp` BFF helper; the authenticator code travels in `X-Admin-Step-Up-Code` and the single-use proof never reaches the browser. Admin sign-in completes the two-factor challenge, so an MFA-enrolled admin can sign in and pass step-up; admins without an authenticator enroll one on `/security` ([GAP-017-003](./integration-handoff.md#gap-017-003)).
- **Audit export.** POST /api/v1/admin/audit-logs/export accepts filters without paging and a UUID Idempotency-Key (audit.export, verified email). A 202 queues private CSV generation. ExportReady links to the authenticated portal, never to storage. At /exports/[exportId], useExport polls Pending or Processing every five seconds in the foreground. Status and download revalidate ownership, identity and current access. The download BFF validates the short-lived HTTPS redirect and returns a no-store location for the client or a 302 for navigation. `getExportDownloadDestination` performs the imperative download request without a React Query hook.
- **Allocation.** CAF-FE-016 is live. AllocateLive searches tenants (tenants.read or subscriptions.allocate), optionally selects a stakeholder from the first 20 tenant-scoped user matches (users.read), and lists active plans (subscriptions.read). After review, confirmation requires subscriptions.allocate and request-bound authenticator step-up. The BFF submits a complimentary AdminAllocation with autoRenew false, separate from paid checkout. An unchanged manual retry reuses the body UUID, a changed request gets a fresh key. Both 201 created and 200 replay open subscription detail with distinct notices. Backend validation rejects invalid periods or intervals, missing or inactive plans, invalid owners, tenant mismatches and conflicting key reuse.
- **Subscription analytics.** Summary, timeline, renewals, active plans and status distribution are live with subscriptions.analytics.read. MRR and ARR stay in their original currencies. Selecting a count, chart point, bar, legend or plan/status segment opens a records dialog. It inherits the report filters, narrows dates for buckets and additionally requires subscriptions.read. The server supplies totalCount and nextCursor. Rows link to subscription detail. The shared `[report]` BFF serves `subscriptions` and `renewal-records` through `listSubscriptionAnalyticsSubscriptions` / `useSubscriptionAnalyticsSubscriptions` and `listSubscriptionAnalyticsRenewalRecords` / `useSubscriptionAnalyticsRenewalRecords`.
- **Invoice summary.** GET /api/v1/admin/invoices/summary requires financial-documents.read. Optional tenantId, currencyCode and half-open issuedFromUtc/issuedToUtc bounds yield invoiceCount, invoiced, collected, outstanding and overdue per currency with currencyDecimalPlaces. All four tile amounts exist, but the summary cannot mirror every list filter (status, customer, number or source). No frontend operation, hook or BFF consumes it. Tiles stay unavailable and never total cursor pages.
- **Payments.** The list and detail reads are live. Design support is partial because CSV export and persisted transition history remain unavailable.
- **Public.** Only `/pricing` calls the API, from a Server Component (`revalidate: 60`). Every CTA is navigation, not an API call. The contact form uses mailto because there is no endpoint.

## Email (B7)

[`email-template-catalog.json`](./email-template-catalog.json) records the backend-owned generic `ExportReady` notification (`NotificationType` 21), its exact internal and localized rendering variables, the trusted User/Admin Portal redemption URL, expiry/authorization rules, and the visual reference proposed by [design-system PR #1](https://github.com/chukwuemekanweke/Project-Template-Design-System/pull/1). That design PR is not yet on design-system `main`; the catalog keeps this dependency explicit.

## Per-screen summary

| Screen                       | Portal        | Route (existing, or proposed)                        | Overall           | Actions | Action classifications                | Gaps (GAP-017-) |
| ---------------------------- | ------------- | ---------------------------------------------------- | ----------------- | ------: | ------------------------------------- | --------------- |
| `ADM-ACTIVE-USERS`           | admin-portal  | /analytics/active-users                              | live              |       3 | live 3                                | 010             |
| `ADM-ALLOCATE`               | admin-portal  | /subscriptions/allocate                              | live              |       5 | live 4, local-static 1                | 009             |
| `ADM-AUDIT`                  | admin-portal  | /audit                                               | live              |       6 | live 6                                | —               |
| `ADM-DASHBOARD`              | admin-portal  | /                                                    | live              |       9 | live 8, local-static 1                | —               |
| `ADM-FORBIDDEN`              | admin-portal  | in-place state                                       | live              |       1 | live 1                                | 004             |
| `ADM-INVOICE-DETAIL`         | admin-portal  | /invoices/[invoiceId], /invoices/[invoiceId]/receipt | live              |       6 | live 2, local-static 1, unavailable 3 | 016, 024        |
| `ADM-INVOICES`               | admin-portal  | /invoices                                            | live              |       4 | live 2, unavailable 2                 | 016             |
| `ADM-KYC`                    | admin-portal  | /kyc                                                 | live              |       5 | live 5                                | —               |
| `ADM-KYC-DETAIL`             | admin-portal  | /kyc/[verificationId]                                | partial           |       2 | live 1, unavailable 1                 | 007             |
| `ADM-NAV-MOBILE`             | admin-portal  | layout                                               | live              |       3 | local-static 1, live 2                | —               |
| `ADM-PAYMENT-ANALYTICS`      | admin-portal  | /analytics/payments                                  | live              |       6 | live 6                                | —               |
| `ADM-PAYMENT-DETAIL`         | admin-portal  | /payments/[paymentId]                                | live              |       1 | live 1                                | —               |
| `ADM-PAYMENTS`               | admin-portal  | /payments                                            | live              |       4 | live 4                                | —               |
| `ADM-PLANS`                  | admin-portal  | /plans                                               | live              |       4 | live 4                                | —               |
| `ADM-PROVIDERS`              | admin-portal  | /providers                                           | live              |       5 | live 2, unavailable 3                 | 012             |
| `ADM-REFERENCE-DATA`         | admin-portal  | /reference-data                                      | partial           |       4 | live 3, unavailable 1                 | 013             |
| `ADM-REGISTRATIONS`          | admin-portal  | /analytics/registrations                             | live              |       3 | live 3                                | 010             |
| `ADM-ROLE-EDIT`              | admin-portal  | /roles/[roleId], /roles/new                          | demo              |       2 | demo 1, unavailable 1                 | 014             |
| `ADM-ROLES`                  | admin-portal  | /roles                                               | demo              |       1 | demo 1                                | 014             |
| `ADM-SIGN-IN`                | admin-portal  | /sign-in                                             | live              |       4 | live 3, unavailable 1                 | 004             |
| `ADM-STEP-UP`                | admin-portal  | dialog on sensitive actions                          | live              |       2 | live 1, local-static 1                | 002, 003        |
| `ADM-SUBSCRIPTION-ANALYTICS` | admin-portal  | /analytics/subscriptions                             | live              |       8 | live 8                                | —               |
| `ADM-SUBSCRIPTION-DETAIL`    | admin-portal  | /subscriptions/[subscriptionId]                      | live              |       4 | live 4                                | —               |
| `ADM-SUBSCRIPTIONS`          | admin-portal  | /subscriptions                                       | live              |       5 | live 4, local-static 1                | —               |
| `ADM-SYSTEM-HEALTH`          | admin-portal  | /system-health                                       | demo              |       2 | demo 2                                | 015             |
| `ADM-USER-DETAIL`            | admin-portal  | /users/[userId]                                      | live              |       8 | live 8                                | 014             |
| `ADM-USERS`                  | admin-portal  | /users                                               | live              |       4 | live 4                                | —               |
| `AUTH-CONFIRM-EMAIL`         | user-portal   | /confirm-email                                       | live              |       2 | live 2                                | —               |
| `AUTH-FORGOT-PASSWORD`       | user-portal   | /forgot-password                                     | live              |       2 | live 1, local-static 1                | 020, 027        |
| `AUTH-GOOGLE-LINK`           | user-portal   | /sign-in (link_required)                             | live              |       2 | live 1, local-static 1                | —               |
| `AUTH-GOOGLE-REGISTER`       | user-portal   | /register?google=continue                            | live              |       2 | live 2                                | —               |
| `AUTH-MESSAGES`              | user-portal   | reference                                            | partial           |       3 | local-static 1, unavailable 2         | 021             |
| `AUTH-PASSKEY-SETUP`         | user-portal   | /passkey-setup                                       | live              |       3 | live 2, local-static 1                | —               |
| `AUTH-REGISTER`              | user-portal   | /register                                            | live              |       4 | live 4                                | —               |
| `AUTH-RESET-PASSWORD`        | user-portal   | /forgot-password (code step)                         | live              |       3 | live 2, local-static 1                | 020             |
| `AUTH-SIGN-IN`               | user-portal   | /sign-in                                             | live              |       6 | live 4, local-static 2                | —               |
| `AUTH-TWO-FACTOR`            | user-portal   | /sign-in/two-factor                                  | live              |       3 | live 3                                | —               |
| `FND-FOUNDATIONS`            | public-portal | /foundations                                         | local-static      |       1 | local-static 1                        | —               |
| `MKT-ABOUT`                  | public-portal | /about                                               | local-static      |       2 | local-static 2                        | —               |
| `MKT-BLOG`                   | public-portal | /blog                                                | local-static      |       2 | local-static 2                        | —               |
| `MKT-CONTACT`                | public-portal | /contact                                             | local-static      |       1 | local-static 1                        | 026             |
| `MKT-FEATURES`               | public-portal | /features                                            | local-static      |       2 | local-static 2                        | —               |
| `MKT-HOME`                   | public-portal | /                                                    | local-static      |       2 | local-static 2                        | —               |
| `MKT-LEGAL`                  | public-portal | /privacy, /terms                                     | local-static      |       1 | local-static 1                        | —               |
| `MKT-NAV-MOBILE`             | public-portal | layout                                               | local-static      |       1 | local-static 1                        | —               |
| `MKT-PRICING`                | public-portal | /pricing                                             | live              |       3 | live 1, local-static 2                | —               |
| `USR-BILLING`                | user-portal   | /billing                                             | live              |       6 | live 4, local-static 2                | 025             |
| `USR-BILLING-HISTORY`        | user-portal   | /billing/history                                     | live              |       5 | live 3, unavailable 2                 | 025             |
| `USR-CHECKOUT`               | user-portal   | /billing/checkout                                    | live              |       5 | live 5                                | —               |
| `USR-CHECKOUT-RESULT`        | user-portal   | /billing/checkout/{success,cancelled,return}         | live              |       2 | live 2                                | —               |
| `USR-DASHBOARD`              | user-portal   | /dashboard                                           | live              |       6 | live 4, unavailable 1, local-static 1 | 019             |
| `USR-INVOICE-DETAIL`         | user-portal   | /billing/invoices/[invoiceId]                        | live              |       4 | live 2, local-static 1, unavailable 1 | 016             |
| `USR-NAV-MOBILE`             | user-portal   | layout                                               | live              |       3 | local-static 1, live 2                | —               |
| `USR-PREFERENCES`            | user-portal   | /preferences                                         | local-static      |       4 | local-static 1, unavailable 3         | 018, 024        |
| `USR-PROFILE`                | user-portal   | /profile                                             | live              |       4 | live 3, unavailable 1                 | 001             |
| `USR-PURCHASE-DETAIL`        | user-portal   | /billing/purchases/[purchaseId]                      | live              |       1 | live 1                                | 016             |
| `USR-RECEIPT-DETAIL`         | user-portal   | /billing/receipts/[receiptId]                        | live              |       4 | live 2, local-static 1, unavailable 1 | 016             |
| `USR-SECURITY`               | user-portal   | /security?tab=…                                      | live              |      16 | local-static 1, live 15               | —               |
| `USR-TWO-FACTOR-SETUP`       | user-portal   | /security (dialog)                                   | live              |       4 | live 2, local-static 2                | —               |
| `USR-VERIFICATION`           | user-portal   | /verification                                        | live              |       4 | live 4                                | —               |
| `USR-WALLET`                 | user-portal   | /wallet (proposed)                                   | mock-preview-only |       4 | unavailable 1, mock-preview-only 3    | 019             |
| `USR-WALLET-TOP-UP`          | user-portal   | /wallet (dialog, proposed)                           | mock-preview-only |       2 | unavailable 1, mock-preview-only 1    | 019             |

`FND-FOUNDATIONS` has no `targetApplication` in the inventory, so the JSON records its portal as `n/a`. The page is served by the Public Portal.

## Screen-inventory reconciliation

The canonical inventory has been reconciled with production routes and backend
source. Historical design classifications remain as design-era metadata;
`implementation.publication.integrationStatus`, deployed routes and the matrix
action classifications describe current live/demo status.

Historically, the inventory legend defined `backend.support` as "judged from handwritten api-client operations" (DR-003), so several screens read as backend-missing after the backend already existed. The proposal below introduced a separate publication/integration view:

The paragraph, sample and table below are retained as the historical proposal
that led to the current `implementation.publication` fields. They are not
pending instructions and must not override the current inventory records.

```jsonc
// legend
"backendEndpointStatus": "Existing | Partial | Missing | Not required (verified against backend source; see api-contract-matrix.json)"

// per screen, beside backend.support
"backend": {
  "support": "<unchanged>",
  "endpointStatus": "<value below>",
  "contractMatrix": "api-contract-matrix.json#<SCREEN-ID>"
}
```

| Screen(s)                                                                                                       | `backend.endpointStatus` | `backend.missingCapabilities` change                                                                                                                                |
| --------------------------------------------------------------------------------------------------------------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADM-DASHBOARD`, `ADM-REGISTRATIONS`, `ADM-ACTIVE-USERS`, `ADM-PAYMENT-ANALYTICS`, `ADM-SUBSCRIPTION-ANALYTICS` | Existing                 | Replace with `[]`; note BE-DS-002 (backend `503a4e5`)                                                                                                               |
| `ADM-USERS`, `ADM-USER-DETAIL`                                                                                  | Existing                 | Replace with "Step-up MFA integration (frontend)"; remove "admin user API"; note the users list has no KYC filter                                                   |
| `ADM-KYC`                                                                                                       | Existing                 | `[]`                                                                                                                                                                |
| `ADM-KYC-DETAIL`                                                                                                | Partial                  | Keep only "Admin refresh/reconcile action"                                                                                                                          |
| `ADM-PAYMENTS`, `ADM-PAYMENT-DETAIL`                                                                            | Existing                 | `[]`                                                                                                                                                                |
| `ADM-PLANS`                                                                                                     | Existing                 | Remove "Admin plan list incl. inactive" and "Create/update/activate plan"; check whether "Subscriber counts" are in `AdminSubscriptionPlanResponse`                 |
| `ADM-SUBSCRIPTIONS`, `ADM-SUBSCRIPTION-DETAIL`                                                                  | Existing                 | `[]`                                                                                                                                                                |
| `ADM-ALLOCATE`                                                                                                  | Existing                 | Replace "Tenant directory" with "Stable allocation error codes"                                                                                                     |
| `ADM-AUDIT`                                                                                                     | Existing                 | `[]` (backend `1fcad50`)                                                                                                                                            |
| `ADM-PROVIDERS`                                                                                                 | Existing                 | Live payment-provider list and step-up activation; only health, credentials/configuration, connection testing and service-provider directory remain unsupported     |
| `ADM-REFERENCE-DATA`                                                                                            | Existing reads           | Countries, languages and currencies are integrated read-only; administrative mutations remain unavailable                                                           |
| `ADM-STEP-UP`                                                                                                   | Existing                 | `[]`; frontend integration tracked as GAP-017-002                                                                                                                   |
| `ADM-FORBIDDEN`                                                                                                 | Existing                 | `[]`                                                                                                                                                                |
| `ADM-SIGN-IN`                                                                                                   | Existing                 | Add "Admin MFA challenge continuation (frontend)"                                                                                                                   |
| `ADM-SYSTEM-HEALTH`                                                                                             | Partial                  | "Per-dependency admin health API (only anonymous aggregate /health)"                                                                                                |
| `ADM-ROLES`, `ADM-ROLE-EDIT`                                                                                    | Missing                  | Add the note "no role/permission read or CRUD by backend design (authorization.md)"                                                                                 |
| `USR-VERIFICATION`                                                                                              | Existing                 | Replace with "Configured provider return route aligned with the frontend route"                                                                                     |
| `USR-PREFERENCES`                                                                                               | Partial                  | Remove "Account-level (cross-device) theme preference" and "Language preference persistence" (backend exists); keep localization and email notification preferences |
| `MKT-HOME`                                                                                                      | Not required             | Also set `backend.support` to "Not required" and `operations` to `[]` (the home page no longer loads plans)                                                         |
| All other screens                                                                                               | Same as `support`        | No change                                                                                                                                                           |

For `ADM-*` screens whose `backend.operations` is empty, add the endpoint keys from the matrix's `endpointCatalogue`, using the inventory's existing `"<operation> <METHOD> <path>"` style and `(not integrated)` in place of an operation name. Two related inventory issues are outside B's ownership, so they are left to the lead and FE-UI-016:

- Historical FE-UI-016 inventory fields are not publication authority. Use `implementation.publication.integrationStatus` in the current screen inventory and inspect the production route composition. In particular, allocation, users, KYC, payments, plans and subscriptions are live; system health remains explicitly demo-only.
- `roadmapTicket` uses roadmap numbering. For example, `USR-SECURITY` has roadmap FE-UI-017 ("Security"), which collides with Trello FE-UI-017 (this mapping) ([GAP-017-023](./integration-handoff.md#gap-017-023)).

## Historical reconciliation with FE-UI-016

These notes record the earlier FE-UI-016 merge context. They are historical;
the canonical inventory and current production source now provide the active
classification.

- **`/forgot-password` layout.** `AUTH-FORGOT-PASSWORD` and `AUTH-RESET-PASSWORD` now render in the standalone auth layout, like `/sign-in`, instead of inside the signed-in dashboard shell (`apps/user-portal/src/lib/user-layout.ts`; DR-167, which depends on FE-UI-016). No matrix entry referred to the shell or navigation for these screens. The route, the BFF calls (`POST /api/auth/password-resets` and `/completions`), the actions and the states are unchanged. The two actions now carry a note recording the delta.
- **Inventory format.** On that branch, every inventory record gains a `qa` block (`surface`, `deployedRoute`), `design.editableArtboards` becomes `design.exportCopies`, and the reference blobs point at `ad9386e`. The matrix reads only `design.artboards` and `design.variants`, which are unchanged, and the screen IDs are identical (62), so the design-reference fields and the join are unaffected. The patch proposal adds `backend.endpointStatus` and `backend.contractMatrix` and touches no FE-UI-016 field. Where it mentions `implementation.status`, `qa.deployedRoute` is now the authority for whether a production route exists.
- **Password-reset response bodies.** FE-UI-016's open item is verified at backend `1fcad50` and recorded as [GAP-017-027](./integration-handoff.md#gap-017-027).
- **`MKT-HOME`.** FE-UI-016's CTA contrast fix is presentation only. The proposal to mark this screen "Not required" still stands.
- **Discrepancy IDs.** The DR IDs cited here (DR-003, 016, 019, 033, 051, 054, 070–074, 089, 160) exist both on main and on the FE-UI-016 branch. FE-UI-016 adds DR-165 to DR-176 and resolves DR-083 and DR-085. This matrix cites none of those except DR-167 above.

## BE-DS-001 and Trello reconciliation

Trello was verified on 2026-11-28:

- [BE-DS-001](https://trello.com/c/unWkpaY0) exists on the Backend Project Template board and is in **DEV TESTING**. Its discovery scope matches this matrix: inventory contracts, permissions, tenant boundaries, ownership and genuine gaps without implementing endpoints.
- [FE-UI-016](https://trello.com/c/JuXUfUhQ) and [FE-UI-017](https://trello.com/c/5e5VLVim) are both in **DOING**.
- Existing CAF-FE and BE-DS cards were refined with the verified findings. Missing owners were created as CAF-FE-018…027 and BE-DS-009…010. The canonical `gaps[].relatedTickets` entries contain the exact card URLs.
- Roadmap IDs in `screen-inventory.json` are not Trello IDs; the collision is tracked by GAP-017-023.

At the original handoff BE-DS-001 was in verification rather than DONE, so FE-UI-017 remained open pending acceptance and the PR #56 merge order.

## Unresolved sources and limitations

- Trello was reconciled on 2026-11-28. Exact verified owners and URLs are in the canonical JSON gap records; roadmap FE-UI identifiers remain distinct from Trello card identifiers.
- The backend was read statically and not run. Generated OpenAPI was not compared. Some controllers declare no status codes (admin user mutations, roles, sessions, two-factor), and those actions say so.
- Plan prices and payment amounts are decimal currency amounts. Analytics dates use UTC days. The historical visual QA evidence predates the integrations.
- Validation (JSON parse, unique IDs, screen joins, shared-reference and gap-reference resolution, implementation-path existence) was run with a temporary script outside the repository.
