# Screen and action API contract matrix (FE-UI-017)

[Design system index](README.md) · [Documentation index](../README.md)

This is the readable summary of [`api-contract-matrix.json`](./api-contract-matrix.json). The JSON file is canonical. It maps every logical screen in [`screen-inventory.json`](./screen-inventory.json) to its user actions, and maps each action to the backend contract that serves it, or records that no backend contract exists. Gaps, owners and ready-to-apply ticket text are in [`integration-handoff.md`](./integration-handoff.md).

FE-UI-017 changes documentation only. No application, package, OpenAPI, lockfile or CI file was changed.

## Baselines

| Source             | Revision                                                                                                                                             | How it was used                                                                                                                                                         |
| ------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Frontend           | `79642f8207962e4160ab23fd387a92d77cf0d784` (origin/main)                                                                                             | Pages, features, BFF route handlers, `browser-api.ts` rewrites, `api-client` contracts/operations, `api-react` hooks/keys/invalidation                                  |
| Backend            | `1fcad50e82198a02e2e0909efb78c9c1cafb3947` (origin/main, "feat(auditing): record and expose unified administrative audit history (#92)", 2026-11-26) | Static read of controllers, `EndpointUrl`, request/response records, `[Authorize]` policies, `[RequireStepUpMfa]`, rate-limit attributes, permission catalogue and docs |
| Design             | `ad9386efe354d0d4d6d9b57d5e1cd492a29cb80d`                                                                                                           | Artboard and variant groups, taken from the screen inventory                                                                                                            |
| Checked-in OpenAPI | `backendprojecttemplatewebapi.json` (OpenAPI 3.1.1, 21 operations)                                                                                   | Compared only. Not refreshed.                                                                                                                                           |

The backend was not run. Its OpenAPI document was not generated, and no endpoint was called. Every statement about the backend comes from source at the commit above. Declared status codes are the ones listed in `[ProducesResponseType]`. Where a controller declares none, the matrix says so instead of guessing.

## How to read the matrix

- **Screen IDs** are the stable IDs from the screen inventory. **Action IDs** are `<SCREEN-ID>.<verb-noun>`. **Shared actions** are `SHARED.<name>`, and screens point to them with `sharedActionRef` instead of repeating them. **Gap IDs** are `GAP-017-NNN`.
- `classification` describes the current frontend:
  - `live`: wired to a backend operation in a deployed route.
  - `partial`: wired, but incomplete or mismatched.
  - `mock-preview-only`: an isolated composition tested with fixtures.
  - `unavailable`: disabled or omitted.
  - `local-static`: local UI, navigation, browser print or static content.
  - `unverified`: code exists, but its use could not be confirmed.
- `backendCapability` describes the backend:
  - `verified-existing`: the endpoint is in source and a frontend operation calls it.
  - `verified-existing-not-integrated`: the endpoint is in source, but no frontend operation calls it yet. Treat these as proposed integrations.
  - `partial`, `missing`, `not-required`: as named.
- A field that does not apply is `{ "value": null, "reason": "…" }`, never a placeholder.
- Full endpoint details are recorded once, in `endpointCatalogue`: authorization, step-up operation, rate-limit policy, declared statuses and response record names, a source `file:line@commit`, whether the endpoint is in the checked-in OpenAPI, and the frontend operation that calls it. Actions refer to endpoints by key.

## Coverage

| Measure                                                         | Count                                                                                                                 |
| --------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------- |
| Inventory screens mapped                                        | **62 / 62**                                                                                                           |
| Actions                                                         | **225** (217 on screens + 8 shared; 15 use `sharedActionRef`)                                                         |
| Actions by classification                                       | live 116 · mock-preview-only 36 · local-static 37 · unavailable 33 · partial 2 · unverified 1                         |
| Actions by backend capability                                   | verified-existing 79 · not-required 46 · verified-existing-not-integrated 34 · integrated 32 · missing 27 · partial 7 |
| Screens by overall classification                               | live 33 · mock-preview-only 15 · local-static 10 · partial 4                                                          |
| Backend endpoints at `1fcad50`                                  | 100 (95 non-webhook + 5 provider webhooks)                                                                            |
| Non-webhook backend endpoints referenced by at least one action | **95 / 95**                                                                                                           |
| Frontend `api-client` operations                                | 51; all 51 match a backend method and path                                                                            |
| Gaps                                                            | 27: blocker 2 · high 5 · medium 11 · low 9                                                                            |

## Drift summary

| Comparison                                | Finding                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| ----------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Checked-in OpenAPI vs backend             | Resolved 2026-12-11: refreshed with `pnpm sync:openapi` from backend `0050486` (113 operations, every frontend operation present, retired avatar path gone). ([GAP-017-001](./integration-handoff.md#gap-017-001))                                                                                                                                                                                                                                                                                                  |
| Frontend operations vs checked-in OpenAPI | 31 of the 48 handwritten operations are not in the file. This includes all two-factor, passkey, session-management, security-activity, password-change, Google flow/link, email-existence and customer subscription operations, plus avatar create/complete.                                                                                                                                                                                                                                                        |
| Frontend operations vs backend            | The payment-provider directory and activation operation now match the backend, including optional reason and server-held step-up proof. The generic active-provider operation accepts the backend optional reason; there is still no UI because the backend exposes no non-payment-provider directory.                                                                                                                                                                                                              |
| Backend vs frontend operations            | 46 non-webhook endpoints have no frontend operation: 39 admin endpoints (users, roles, sessions, KYC, payments, plans, subscriptions, allocation, analytics, audit export), plus step-up verification, the payment-provider list, languages, customer KYC (2) and preferences (2).                                                                                                                                                                                                                                  |
| BFF vs operations                         | Every authenticated User Portal operation goes through a same-origin BFF route. User Portal email/password registration also uses `POST /api/auth/registrations`; the exact shared `signUp` operation is rewritten while Google and passkey registration remain on their dedicated flows. Admin Portal Google sign-in is not a supported portal capability, so its unused BFF route was removed while the backend/shared-client capability remains ([GAP-017-022](./integration-handoff.md#gap-017-022), resolved). |
| Docs/inventory vs backend                 | Several sources still say "no API exists" when the backend now has one: admin compositions (DR-070…074), `productionAdminDashboard`, `USR-PREFERENCES` and DR-051 (no preferences API), and the OKF authentication domain ("no step-up endpoint or admin MFA exists"). Customer KYC was reconciled by CAF-FE-006. The patch proposal below covers the remaining inventory drift.                                                                                                                                    |

## Authentication and security (B4)

- **Session architecture.** No regression was found. Access and refresh tokens are kept only in HttpOnly `__Host-` cookies. The BFFs return safe metadata. `API_BASE_URL` is private. Browser-direct calls go only to intentionally public operations such as countries, plans, email existence and the confirmation-code request; email/password registration uses the same-origin BFF. The browser never imports `@template/api-client/server`.
- **Refresh coordination.** One refresh runs per refresh token, and failed requests retry once. Domain 401 responses, such as `invalid_two_factor_code`, skip the refresh. Shared action: `SHARED.user-refresh-session`.
- **`returnTo`.** Destinations are validated by `safeSignInDestination` (`apps/user-portal/src/lib/sign-in.ts`). The public-path allowlist is `apps/user-portal/src/lib/public-paths.ts`.
- **Google.** The flow starts only when the user activates it. The flow token stays in an HttpOnly cookie. The four outcomes (authenticated, `two_factor_required`, `link_required`, registration) each map to `AUTH-*` actions.
- **MFA challenge vs session.** In the User Portal, no session cookie is set until `/api/auth/session/two-factor` succeeds. The Admin Portal follows the same pattern: the challenge stays in the HttpOnly `__Host-admin-two-factor-challenge` cookie, and admin role admission runs after `/api/auth/session/two-factor` succeeds. Administrators enroll an authenticator on the Admin Portal `/security` page ([GAP-017-003](./integration-handoff.md#gap-017-003), resolved).
- **Step-up MFA.** Every admin mutation requires `X-Step-Up-Authorization`, obtained from `POST /api/v1/authentication/security/step-up/verifications`. The proof is accepted with authenticator codes only, is bound to the user, session, operation and exact method, path, query and body, lasts two minutes and is consumed on first use. Every live admin mutation obtains it inside its BFF route through `withAdminStepUp`; the proof never reaches the browser, and the admin session fetch never replays a privileged write after a session refresh ([GAP-017-002](./integration-handoff.md#gap-017-002), resolved for live mutations).
- **Admin authorization.** Admission checks one configured role claim. The backend evaluates 15 permissions across four seeded roles from current role membership on every request, and does not trust JWT role claims. No endpoint returns the caller's permissions, so a 403 should hide or disable one section, not fail the page ([GAP-017-004](./integration-handoff.md#gap-017-004)).
- **Passkeys.** The browser uses WebAuthn JSON wire shapes. Base64url conversion lives in `@template/api-client/browser`. Sign-in options and completion go through the BFF only, with a single-use flow cookie.
- **Session revocation.** Customers can revoke one session or all other sessions. A password-reset completion revokes all sessions on the backend (`CompletePasswordResetHandler.cs:59`) and returns no tokens.
- **Lockout, rate limits and enumeration.** The backend sends 423 for a lockout with no duration. Rate-limit policies cover sign-in, sign-up, email operations, password reset, refresh and two-factor. Email-existence checks enumerate by design. A password-reset request for an unknown email returns 404, and the BFF folds that into the accepted response ([GAP-017-020](./integration-handoff.md#gap-017-020), BE-DS-006).
- **Password reset.** The request body is `{email}`. The completion body is `{email, otp, password, confirmPassword}`. There is no standalone OTP verification endpoint, and none is used. Invalid, expired and used codes all return one 400 problem without a stable code. The backend returns no resend cooldown or expiry. The request BFF's accepted 202 body still differs between known emails (the backend message, "…a password reset OTP will be sent shortly.", `PasswordResetsController.cs:49`) and unknown emails (the BFF's fixed "…a password reset code will be sent shortly."), so the network response enumerates accounts even though the on-screen copy is identical ([GAP-017-027](./integration-handoff.md#gap-017-027), medium, frontend BFF: always return the fixed message).
- **AuthStates.** Real outcomes are mapped in `auth-feedback.ts` and `sign-in-feedback.ts`. Attempt counts and lockout durations are not supported and are recorded as gaps ([GAP-017-021](./integration-handoff.md#gap-017-021)).
- **Avatar.** The flow is create (BFF), then a direct storage `PUT` with the server-supplied method and headers and `credentials: "omit"`, with no app auth, tenant or correlation headers (`avatar-upload.ts:24-28`), then complete with the `uploadId` (BFF). The backend validates the upload at completion: 400 for expired or invalid, 409 if the upload changed.
- **Preferences and dashboard.** Theme is stored on the device. The backend preference API (`theme`, `language`) exists but is not used ([GAP-017-018](./integration-handoff.md#gap-017-018)). The dashboard tiles read profile, subscription, two-factor, passkeys, sessions and billing history. The wallet tile is unavailable.

## Commercial (B5)

- **Pricing, plans, checkout and return** are live. The backend is authoritative for price, currency (actual decimal amounts), interval, eligibility, payment link and status. The purchase call sends `Idempotency-Key`. Bachs uses intent-specific subscription return URLs and appends `purchaseId`; the frontend validates that lookup key, falls back to matching browser state only when it is absent, and reads the outcome only from owner-scoped purchase status. Canonical navigation preserves the id. Cache invalidation is scoped to the billing owner.
- **Billing history** uses page/pageSize, with no filters or export. Rows link to invoice and receipt detail only when the backend supplies authoritative document identifiers ([GAP-017-025](./integration-handoff.md#gap-017-025)).
- **Customer invoices and subscription receipts** are live through owner-scoped, cursor-paginated reads and same-origin BFF routes. Browser print is `local-static`; server PDF download, email delivery and invoice payment remain `unavailable` ([GAP-017-016](./integration-handoff.md#gap-017-016)). Admin document reads remain unsupported.
- **Wallet.** Transactions, top-up lookup and payment initiation exist on the backend, but there is no balance read model (BE-DS-005) and no customer list of providers. The initiate amount is a decimal with no idempotency key ([GAP-017-019](./integration-handoff.md#gap-017-019)).
- **Customer KYC.** CAF-FE-006 integrates status and start/resume/restart through authenticated BFF routes. The frontend navigates only to the backend-returned `verificationUrl`, re-reads authoritative state on `/verification`, and polls `Pending`/`InProgress` with a bounded budget. The provider return URL remains environment-specific backend configuration.

## Admin and public (B6)

- **Admin.** Backend endpoints now exist for the dashboard (BE-DS-002), users, roles assignment, sessions, KYC (read-only), payments, plans, subscriptions and allocation, analytics, audit and export, and payment providers. Users, KYC, payments, registration, active-user and payment analytics, plans, subscriptions, allocation and audit history are live (audit export is deliberately not integrated; see BE-EXPORT-01 / FE-EXPORT-01); the remaining routes publish demo compositions (see [`admin-demo-data-policy.md`](./admin-demo-data-policy.md)). Pagination differs by endpoint:
  - Offset (`page`/`pageSize`): users, audit.
  - Cursor (`cursor`/`limit`): KYC, payments, subscriptions.
  - Analytics take `DateOnly` `from`/`to` and an `interval` (default `Day`).
  - Reads need permission only. Mutations need permission plus step-up and a non-empty reason.
  - There is no role/permission CRUD, by backend design (CAF-FE-008 stays). The tenant directory (`GET /api/v1/admin/tenants`, `subscriptions.allocate`) serves allocation only; there is no admin health API or currencies endpoint.
- **Admin billing (CAF-FE-013/014/015, backend `a4d3274a732e2f2604ae5cb498a7e32954670c0c`).**
  - Payment analytics: five reports under `payments.analytics.read`, one allowlisted BFF route, inclusive UTC `DateOnly` `From`/`To` (maximum 366 days). Amounts stay actual decimal amounts of one currency and are never combined.
  - Plans: list (`subscriptions.read`), create, update and activation (`subscriptions.plans.manage`; step-up `CreateSubscriptionPlan`, `UpdateSubscriptionPlan`, `SetSubscriptionPlanActivation`). Prices are actual decimal amounts per interval. No currency directory or subscriber counts exist.
  - Subscriptions: list and detail (`subscriptions.read`), immediate cancellation, cancellation at period end and purchase fulfillment retry (`subscriptions.manage`; step-up `CancelSubscriptionImmediately`, `CancelSubscriptionAtPeriodEnd`, `RetrySubscriptionPurchaseFulfillment`). Filters are status, plan, owner type and renewal; there is no search or reactivation. A retry returns `202` and is shown as requested.
  - Every write goes through the shared `withAdminStepUp` BFF helper; the authenticator code travels in `X-Admin-Step-Up-Code` and the single-use proof never reaches the browser. Admin sign-in completes the two-factor challenge, so an MFA-enrolled admin can sign in and pass step-up; admins without an authenticator enroll one on `/security` ([GAP-017-003](./integration-handoff.md#gap-017-003)).
- **Admin audit history and export (CAF-FE-022 / FE-EXPORT-01, backend `7821093`).** `GET /api/v1/admin/audit-logs` (`audit.read`) and `POST /api/v1/admin/audit-logs/export` (`audit.export`) use allowlisted, `no-store, private` BFF routes. Export sends the applied backend filters without pagination plus a UUID `Idempotency-Key`, returns queued `202` feedback, and is generated by Consumer. The generic `ExportReady` email links to authenticated `/exports/{exportId}` status/redemption; the BFF forwards the backend’s short-lived private redirect without buffering files or exposing bearer tokens.
- **Public.** Only `/pricing` calls the API, from a Server Component (`revalidate: 60`). Every CTA is navigation, not an API call. The contact form uses mailto because there is no endpoint.

## Email (B7)

[`email-template-catalog.json`](./email-template-catalog.json) now also records the backend-owned generic `ExportReady` notification (`NotificationType` 21), its trusted application redemption URL, expiry metadata, and the rule that durable email content never contains a presigned URL or storage key. The original 22 design templates and their remaining BE-DS-008 work are unchanged.

## Per-screen summary

| Screen                       | Portal        | Route (existing, or proposed)                | Overall           | Actions | Action classifications                             | Gaps (GAP-017-)    |
| ---------------------------- | ------------- | -------------------------------------------- | ----------------- | ------: | -------------------------------------------------- | ------------------ |
| `ADM-ACTIVE-USERS`           | admin-portal  | /analytics/active-users                      | live              |       3 | live 3                                             | 010                |
| `ADM-ALLOCATE`               | admin-portal  | /subscriptions/allocate                      | live              |       4 | live 3, local-static 1                             | 009                |
| `ADM-AUDIT`                  | admin-portal  | /audit                                       | live              |       4 | live 4                                             | —                  |
| `ADM-DASHBOARD`              | admin-portal  | /                                            | live              |       8 | live 8                                             | —                  |
| `ADM-FORBIDDEN`              | admin-portal  | in-place state                               | partial           |       1 | partial 1                                          | 004                |
| `ADM-INVOICE-DETAIL`         | admin-portal  | /invoices/[invoiceId] (proposed)             | mock-preview-only |       4 | mock-preview-only 1, unavailable 2, local-static 1 | 016, 024           |
| `ADM-INVOICES`               | admin-portal  | /invoices (proposed)                         | mock-preview-only |       3 | mock-preview-only 1, unavailable 2                 | 016                |
| `ADM-KYC`                    | admin-portal  | /kyc (proposed)                              | mock-preview-only |       5 | mock-preview-only 5                                | 007                |
| `ADM-KYC-DETAIL`             | admin-portal  | /kyc/[verificationId] (proposed)             | mock-preview-only |       2 | mock-preview-only 1, unavailable 1                 | 007                |
| `ADM-NAV-MOBILE`             | admin-portal  | layout                                       | local-static      |       2 | local-static 1, live 1                             | —                  |
| `ADM-PAYMENT-ANALYTICS`      | admin-portal  | /analytics/payments                          | live              |       6 | live 6                                             | —                  |
| `ADM-PAYMENT-DETAIL`         | admin-portal  | /payments/[paymentId]                        | live              |       1 | live 1                                             | —                  |
| `ADM-PAYMENTS`               | admin-portal  | /payments                                    | live              |       4 | live 4                                             | —                  |
| `ADM-PLANS`                  | admin-portal  | /plans                                       | live              |       4 | live 4                                             | —                  |
| `ADM-PROVIDERS`              | admin-portal  | /providers                                   | live              |       5 | live 3, unavailable 2                              | 001                |
| `ADM-REFERENCE-DATA`         | admin-portal  | /reference-data                              | partial           |       4 | live 3, unavailable 1                              | 013                |
| `ADM-REGISTRATIONS`          | admin-portal  | /analytics/registrations                     | live              |       3 | live 3                                             | 010                |
| `ADM-ROLE-EDIT`              | admin-portal  | /roles/[roleId], /roles/new (proposed)       | mock-preview-only |       2 | mock-preview-only 1, unavailable 1                 | 014                |
| `ADM-ROLES`                  | admin-portal  | /roles (proposed)                            | mock-preview-only |       1 | mock-preview-only 1                                | 014                |
| `ADM-SIGN-IN`                | admin-portal  | /sign-in                                     | live              |       4 | live 3, unverified 1                               | 004, 022           |
| `ADM-STEP-UP`                | admin-portal  | dialog (proposed)                            | mock-preview-only |       2 | unavailable 1, local-static 1                      | 002, 003           |
| `ADM-SUBSCRIPTION-ANALYTICS` | admin-portal  | /analytics/subscriptions                     | live              |       6 | live 5, partial 1                                  | —                  |
| `ADM-SUBSCRIPTION-DETAIL`    | admin-portal  | /subscriptions/[subscriptionId]              | live              |       4 | live 4                                             | —                  |
| `ADM-SUBSCRIPTIONS`          | admin-portal  | /subscriptions                               | live              |       5 | live 4, local-static 1                             | —                  |
| `ADM-SYSTEM-HEALTH`          | admin-portal  | /system-health (proposed)                    | mock-preview-only |       2 | mock-preview-only 2                                | 015                |
| `ADM-USER-DETAIL`            | admin-portal  | /users/[userId] (proposed)                   | mock-preview-only |       8 | mock-preview-only 8                                | 002, 003, 006, 014 |
| `ADM-USERS`                  | admin-portal  | /users (proposed)                            | mock-preview-only |       4 | mock-preview-only 4                                | 006                |
| `AUTH-CONFIRM-EMAIL`         | user-portal   | /confirm-email                               | live              |       2 | live 2                                             | —                  |
| `AUTH-FORGOT-PASSWORD`       | user-portal   | /forgot-password                             | live              |       2 | live 1, local-static 1                             | 020                |
| `AUTH-GOOGLE-LINK`           | user-portal   | /sign-in (link_required)                     | live              |       2 | live 1, local-static 1                             | —                  |
| `AUTH-GOOGLE-REGISTER`       | user-portal   | /register?google=continue                    | live              |       2 | live 2                                             | —                  |
| `AUTH-MESSAGES`              | user-portal   | reference                                    | partial           |       3 | local-static 1, unavailable 2                      | 021                |
| `AUTH-PASSKEY-SETUP`         | user-portal   | /passkey-setup                               | live              |       3 | live 2, local-static 1                             | —                  |
| `AUTH-REGISTER`              | user-portal   | /register                                    | live              |       4 | live 4                                             | 022                |
| `AUTH-RESET-PASSWORD`        | user-portal   | /forgot-password (code step)                 | live              |       3 | live 2, local-static 1                             | 020                |
| `AUTH-SIGN-IN`               | user-portal   | /sign-in                                     | live              |       6 | live 4, local-static 2                             | —                  |
| `AUTH-TWO-FACTOR`            | user-portal   | /sign-in/two-factor                          | live              |       3 | live 3                                             | —                  |
| `FND-FOUNDATIONS`            | public-portal | /foundations                                 | local-static      |       1 | local-static 1                                     | —                  |
| `MKT-ABOUT`                  | public-portal | /about                                       | local-static      |       2 | local-static 2                                     | —                  |
| `MKT-BLOG`                   | public-portal | /blog                                        | local-static      |       2 | local-static 2                                     | —                  |
| `MKT-CONTACT`                | public-portal | /contact                                     | local-static      |       1 | local-static 1                                     | 026                |
| `MKT-FEATURES`               | public-portal | /features                                    | local-static      |       2 | local-static 2                                     | —                  |
| `MKT-HOME`                   | public-portal | /                                            | local-static      |       2 | local-static 2                                     | —                  |
| `MKT-LEGAL`                  | public-portal | /privacy, /terms                             | local-static      |       1 | local-static 1                                     | —                  |
| `MKT-NAV-MOBILE`             | public-portal | layout                                       | local-static      |       1 | local-static 1                                     | —                  |
| `MKT-PRICING`                | public-portal | /pricing                                     | live              |       3 | live 1, local-static 2                             | —                  |
| `USR-BILLING`                | user-portal   | /billing                                     | live              |       6 | live 4, local-static 2                             | 025                |
| `USR-BILLING-HISTORY`        | user-portal   | /billing/history                             | live              |       5 | live 2, unavailable 3                              | 016, 025           |
| `USR-CHECKOUT`               | user-portal   | /billing/checkout                            | live              |       5 | live 5                                             | —                  |
| `USR-CHECKOUT-RESULT`        | user-portal   | /billing/checkout/{success,cancelled,return} | live              |       2 | live 2                                             | —                  |
| `USR-DASHBOARD`              | user-portal   | /dashboard                                   | live              |       6 | live 4, unavailable 1, local-static 1              | 019                |
| `USR-INVOICE-DETAIL`         | user-portal   | /billing/invoices/[invoiceId]                | live              |       3 | live 1, unavailable 1, local-static 1              | —                  |
| `USR-NAV-MOBILE`             | user-portal   | layout                                       | live              |       3 | live 2, local-static 1                             | —                  |
| `USR-PREFERENCES`            | user-portal   | /preferences                                 | local-static      |       4 | local-static 1, unavailable 3                      | 018, 024           |
| `USR-PROFILE`                | user-portal   | /profile                                     | live              |       4 | live 3, unavailable 1                              | 001                |
| `USR-PURCHASE-DETAIL`        | user-portal   | /billing/purchases/[purchaseId]              | live              |       1 | live 1                                             | 016                |
| `USR-RECEIPT-DETAIL`         | user-portal   | /billing/receipts/[receiptId]                | live              |       2 | live 1, local-static 1                             | —                  |
| `USR-SECURITY`               | user-portal   | /security?tab=…                              | live              |      16 | live 15, local-static 1                            | —                  |
| `USR-TWO-FACTOR-SETUP`       | user-portal   | /security (dialog)                           | live              |       4 | live 2, local-static 2                             | —                  |
| `USR-VERIFICATION`           | user-portal   | /verification                                | live              |       4 | live 4                                             | —                  |
| `USR-WALLET`                 | user-portal   | /wallet (proposed)                           | mock-preview-only |       4 | mock-preview-only 3, unavailable 1                 | 019                |
| `USR-WALLET-TOP-UP`          | user-portal   | /wallet (dialog, proposed)                   | mock-preview-only |       2 | mock-preview-only 1, unavailable 1                 | 019                |

`FND-FOUNDATIONS` has no `targetApplication` in the inventory, so the JSON records its portal as `n/a`. The page is served by the Public Portal.

## Patch proposal for shared screen-inventory fields

FE-UI-017 does not edit `screen-inventory.json`. The lead should apply the changes below after reconciling with FE-UI-016.

The inventory legend defines `backend.support` as "judged from handwritten api-client operations" (DR-003). Under that definition, admin screens are correctly "Missing" today, but the field reads as "the backend lacks it", which is now false. The proposal therefore adds fields and leaves the meaning of `support` alone:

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

| Screen(s)                                                                                                       | `backend.endpointStatus` | `backend.missingCapabilities` change                                                                                                                                                   |
| --------------------------------------------------------------------------------------------------------------- | ------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `ADM-DASHBOARD`, `ADM-REGISTRATIONS`, `ADM-ACTIVE-USERS`, `ADM-PAYMENT-ANALYTICS`, `ADM-SUBSCRIPTION-ANALYTICS` | Existing                 | Replace with `[]`; note BE-DS-002 (backend `503a4e5`)                                                                                                                                  |
| `ADM-USERS`, `ADM-USER-DETAIL`                                                                                  | Existing                 | Replace with "Step-up MFA integration (frontend)"; remove "admin user API"; note the users list has no KYC filter                                                                      |
| `ADM-KYC`                                                                                                       | Existing                 | `[]`                                                                                                                                                                                   |
| `ADM-KYC-DETAIL`                                                                                                | Partial                  | Keep only "Admin refresh/reconcile action"                                                                                                                                             |
| `ADM-PAYMENTS`, `ADM-PAYMENT-DETAIL`                                                                            | Existing                 | `[]`                                                                                                                                                                                   |
| `ADM-PLANS`                                                                                                     | Existing                 | Remove "Admin plan list incl. inactive" and "Create/update/activate plan"; check whether "Subscriber counts" are in `AdminSubscriptionPlanResponse`                                    |
| `ADM-SUBSCRIPTIONS`, `ADM-SUBSCRIPTION-DETAIL`                                                                  | Existing                 | `[]`                                                                                                                                                                                   |
| `ADM-ALLOCATE`                                                                                                  | Existing                 | Replace "Tenant directory" with "Stable allocation error codes"                                                                                                                        |
| `ADM-AUDIT`                                                                                                     | Existing                 | `[]` (backend `1fcad50`)                                                                                                                                                               |
| `ADM-PROVIDERS`                                                                                                 | Partial                  | Replace "Provider list/read endpoints" with "Non-payment provider listing; configure/test endpoints"; replace "Step-up enforcement" with "Frontend step-up support (backend enforces)" |
| `ADM-REFERENCE-DATA`                                                                                            | Existing reads           | Countries, languages and currencies are integrated read-only; administrative mutations remain unavailable                                                                              |
| `ADM-STEP-UP`                                                                                                   | Existing                 | `[]`; frontend integration tracked as GAP-017-002                                                                                                                                      |
| `ADM-FORBIDDEN`                                                                                                 | Existing                 | `[]`                                                                                                                                                                                   |
| `ADM-SIGN-IN`                                                                                                   | Existing                 | Add "Admin MFA challenge continuation (frontend)"                                                                                                                                      |
| `ADM-SYSTEM-HEALTH`                                                                                             | Partial                  | "Per-dependency admin health API (only anonymous aggregate /health)"                                                                                                                   |
| `ADM-ROLES`, `ADM-ROLE-EDIT`                                                                                    | Missing                  | Add the note "no role/permission read or CRUD by backend design (authorization.md)"                                                                                                    |
| `USR-VERIFICATION`                                                                                              | Existing                 | Replace with "Configured provider return route aligned with the frontend route"                                                                                                        |
| `USR-PREFERENCES`                                                                                               | Partial                  | Remove "Account-level (cross-device) theme preference" and "Language preference persistence" (backend exists); keep localization and email notification preferences                    |
| `MKT-HOME`                                                                                                      | Not required             | Also set `backend.support` to "Not required" and `operations` to `[]` (the home page no longer loads plans)                                                                            |
| All other screens                                                                                               | Same as `support`        | No change                                                                                                                                                                              |

For `ADM-*` screens whose `backend.operations` is empty, add the endpoint keys from the matrix's `endpointCatalogue`, using the inventory's existing `"<operation> <METHOD> <path>"` style and `(not integrated)` in place of an operation name. Two related inventory issues are outside B's ownership, so they are left to the lead and FE-UI-016:

- `implementation.status` is `Missing` for screens whose preview composition exists. On the FE-UI-016 branch, `qa.deployedRoute` is the field that says whether a production route exists, so use it, not `implementation.status`, when deciding whether an integration may publish a route. Screens affected include including `ADM-ALLOCATE`, `ADM-USERS`, `ADM-PLANS`, `USR-VERIFICATION` and `USR-WALLET`.
- `roadmapTicket` uses roadmap numbering. For example, `USR-SECURITY` has roadmap FE-UI-017 ("Security"), which collides with Trello FE-UI-017 (this mapping) ([GAP-017-023](./integration-handoff.md#gap-017-023)).

## Reconciliation with FE-UI-016

These notes reconcile FE-UI-016 (`4af73eb` on `feat/fe-ui-016-final-visual-qa`, not yet on main). The DR IDs that are new on that branch depend on FE-UI-016 merging.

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

BE-DS-001 is in verification rather than DONE, so FE-UI-017 remains open pending acceptance and the PR #56 merge order.

## Unresolved sources and limitations

- Trello was reconciled on 2026-11-28. Exact verified owners and URLs are in the canonical JSON gap records; roadmap FE-UI identifiers remain distinct from Trello card identifiers.
- The backend was read statically and not run. Generated OpenAPI was not compared. Some controllers declare no status codes (admin user mutations, roles, sessions, two-factor), and those actions say so.
- The extractor truncated the full parameter list of `ListSubscriptionsRequest`, and the action records this. The response field lists of admin records are named but not copied.
- The units of the admin plan price wire fields and of the `initiatePayment` amount were not confirmed. The backend's timezone semantics for `DateOnly` analytics ranges are assumed to be UTC days and were not verified.
- FE-UI-016 may change UI semantics. Any deltas the lead relays must be reconciled into this matrix before final sign-off.
- Validation (JSON parse, unique IDs, screen joins, shared-reference and gap-reference resolution, implementation-path existence) was run with a temporary script outside the repository.
