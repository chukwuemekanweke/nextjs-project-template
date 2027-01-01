# Route mapping

[Design system index](README.md) · [Documentation index](../README.md)

Existing and proposed App Router routes for every logical screen, with application ownership, authentication boundary and implementation status. The per-screen source of truth is [`screen-inventory.json`](./screen-inventory.json) (`route` object); this page is the route-centric view plus the rules that keep boundaries intact.

Routes were re-read from `apps/*/src/app/**/page.tsx`, each portal's production composition, `src/proxy.ts`, `src/config/navigation.ts` and the live/demo boundary tests at frontend base `33e9cf7`.

## Rules for every route change

1. **One responsive route per logical screen.** Mobile and dark artboards never become routes; one `page.tsx` renders every viewport and theme.
2. **Business states are not routes.** Billing, KYC, checkout-result and auth states are resolved from backend data inside the page. The only exception is existing behaviour: the checkout return routes (`/billing/checkout/{success,cancelled,return}`) stay because the payment provider redirects to them; the route selects wording only, and the outcome always comes from purchase status.
3. **Guards are additive.** New public pages (for example `/forgot-password`, Trello FE-UI-020) are added to the exact `PUBLIC_PATHS` set in `apps/user-portal/src/lib/public-paths.ts`, which `apps/user-portal/src/proxy.ts` consults; anonymous pages are also added to the authentication-layout paths in `apps/user-portal/src/lib/user-layout.ts` so they never show the signed-in dashboard chrome (FE-UI-016, [DR-167](./discrepancy-register.md#dr-167)). Never widen the proxy matcher or bypass `resolveRouteSession`. New admin routes inherit the admin proxy's admission (`isAdminPortalAccessToken`, any seeded administrative role); give a navigation item a `permission` only when its primary read is live, using the backend endpoint policy. The backend stays authoritative for every privileged call.
4. **Dialogs and drawers stay on their parent route.** Two-factor setup, wallet top-up, the plan editor and step-up confirmation are overlays. Use a search parameter (`?tab=`, `?edit=`) only where deep-linking is useful, never a parallel route.
5. **No accidental capability claims.** A route without backend support may be published only as an explicit demo composition under the [admin demo-data policy](./admin-demo-data-policy.md), with visible sample-data disclosure and no API fallback. All other backend-gated compositions remain workbench-only.
6. **Navigation config stays in the app.** `apps/*/src/config/navigation.ts` owns items, groups and visibility; `@template/dashboard-ui` only renders them.

## Route table by application

### `apps/public-portal`

| Route (existing → proposed) | Type   | Auth   | Screen           | Status      | Class | Backend      |
| --------------------------- | ------ | ------ | ---------------- | ----------- | ----- | ------------ |
| `/`                         | page   | public | `MKT-HOME`       | Partial     | B     | Partial      |
| `/about`                    | page   | public | `MKT-ABOUT`      | Partial     | C     | Not required |
| `/blog`                     | page   | public | `MKT-BLOG`       | Partial     | C     | Not required |
| `/contact`                  | page   | public | `MKT-CONTACT`    | Partial     | D     | Missing      |
| `/features`                 | page   | public | `MKT-FEATURES`   | Partial     | C     | Not required |
| `/pricing`                  | page   | public | `MKT-PRICING`    | Implemented | A     | Existing     |
| `/privacy, /terms`          | page   | public | `MKT-LEGAL`      | Partial     | C     | Not required |
| —                           | layout | public | `MKT-NAV-MOBILE` | Partial     | B     | Not required |

### `apps/user-portal`

| Route (existing → proposed)                                                                  | Type          | Auth                               | Screen                 | Status         | Class | Backend      |
| -------------------------------------------------------------------------------------------- | ------------- | ---------------------------------- | ---------------------- | -------------- | ----- | ------------ |
| `/billing`                                                                                   | page          | authenticated                      | `USR-BILLING`          | Implemented    | A     | Existing     |
| `/billing/checkout`                                                                          | page          | authenticated                      | `USR-CHECKOUT`         | Implemented    | A     | Existing     |
| `/billing/checkout/success, /billing/checkout/cancelled, /billing/checkout/return`           | page          | authenticated                      | `USR-CHECKOUT-RESULT`  | Implemented    | A     | Existing     |
| `/billing/history`                                                                           | page          | authenticated                      | `USR-BILLING-HISTORY`  | Implemented    | A     | Partial      |
| `/billing/purchases/[purchaseId]`                                                            | page          | authenticated                      | `USR-PURCHASE-DETAIL`  | Implemented    | B     | Partial      |
| `/confirm-email`                                                                             | page          | public                             | `AUTH-CONFIRM-EMAIL`   | Implemented    | A     | Existing     |
| `/dashboard`                                                                                 | page          | authenticated                      | `USR-DASHBOARD`        | Implemented    | B     | Partial      |
| `/forgot-password`                                                                           | page          | public                             | `AUTH-FORGOT-PASSWORD` | Implemented    | A     | Existing     |
| `/forgot-password (code step)`                                                               | in-page-state | public                             | `AUTH-RESET-PASSWORD`  | Implemented    | A     | Existing     |
| `/passkey-setup`                                                                             | page          | authenticated (no dashboard shell) | `AUTH-PASSKEY-SETUP`   | Implemented    | A     | Existing     |
| `/preferences`                                                                               | page          | authenticated                      | `USR-PREFERENCES`      | Implemented    | C     | Partial      |
| `/profile`                                                                                   | page          | authenticated                      | `USR-PROFILE`          | Implemented    | A     | Partial      |
| `/register`                                                                                  | page          | public                             | `AUTH-REGISTER`        | Implemented    | A     | Existing     |
| `/register?google=continue`                                                                  | in-page-state | public (Google flow cookie)        | `AUTH-GOOGLE-REGISTER` | Implemented    | A     | Existing     |
| `/security` → `/security?tab={overview\|password\|passkeys\|two-factor\|sessions\|activity}` | page          | authenticated                      | `USR-SECURITY`         | Implemented    | A     | Existing     |
| `/security (dialog)`                                                                         | dialog        | authenticated                      | `USR-TWO-FACTOR-SETUP` | Implemented    | A     | Existing     |
| `/sign-in`                                                                                   | page          | public                             | `AUTH-SIGN-IN`         | Implemented    | A     | Existing     |
| `/sign-in (link_required state)`                                                             | in-page-state | public (Google flow cookie)        | `AUTH-GOOGLE-LINK`     | Implemented    | A     | Existing     |
| `/sign-in/two-factor`                                                                        | page          | public (challenge cookie)          | `AUTH-TWO-FACTOR`      | Implemented    | A     | Existing     |
| `/billing/invoices`, `/billing/invoices/[invoiceId]`                                         | page          | authenticated (owner-scoped)       | `USR-INVOICE-DETAIL`   | Implemented    | A     | Existing     |
| `/billing/receipts`, `/billing/receipts/[receiptId]`                                         | page          | authenticated (owner-scoped)       | `USR-RECEIPT-DETAIL`   | Implemented    | A     | Existing     |
| `/verification`                                                                              | page          | authenticated                      | `USR-VERIFICATION`     | Implemented    | A     | Existing     |
| — → `/wallet`                                                                                | page          | authenticated                      | `USR-WALLET`           | Missing        | D     | Partial      |
| — → `/wallet (dialog)`                                                                       | dialog        | authenticated                      | `USR-WALLET-TOP-UP`    | Missing        | D     | Partial      |
| —                                                                                            | none          | n/a                                | `AUTH-MESSAGES`        | Reference-only | B     | Partial      |
| —                                                                                            | layout        | authenticated                      | `USR-NAV-MOBILE`       | Partial        | B     | Not required |

Security (Trello FE-UI-008, roadmap FE-UI-017): `/security` is the only security route. `?tab=overview|password|passkeys|two-factor|sessions|activity` selects the section (absent or unknown values show the overview); `SecurityTabs` derives the active tab from the URL on every render (`useSearchParams`) and replaces the query in place on tab change (`history.replaceState`, no history entry, no server round trip), so links, refresh and shared URLs always match the shown tab. Inactive tabs are unmounted. Two-factor setup, recovery codes, the disable/regenerate proof, passkey naming and every sign-out/removal confirmation remain dialogs on `/security`, never routes.

### `apps/admin-portal`

| Route (existing → proposed)                              | Type          | Auth                                                                                            | Screen                       | Status      | Class | Integration |
| -------------------------------------------------------- | ------------- | ----------------------------------------------------------------------------------------------- | ---------------------------- | ----------- | ----- | ----------- |
| `/`                                                      | page          | admin                                                                                           | `ADM-DASHBOARD`              | Implemented | C     | Live        |
| `/sign-in`                                               | page          | public                                                                                          | `ADM-SIGN-IN`                | Implemented | B     | Live        |
| `(dialog on sensitive admin actions)`                    | dialog        | admin + fresh MFA                                                                               | `ADM-STEP-UP`                | Implemented | D     | Live        |
| `(in-place state on any admin route)`                    | in-page-state | admin                                                                                           | `ADM-FORBIDDEN`              | Implemented | C     | Live        |
| `/analytics/active-users`                                | page          | admin (users.analytics.read)                                                                    | `ADM-ACTIVE-USERS`           | Implemented | D     | Live        |
| `/analytics/payments`                                    | page          | admin (payments.analytics.read)                                                                 | `ADM-PAYMENT-ANALYTICS`      | Implemented | D     | Live        |
| `/analytics/registrations`                               | page          | admin (users.analytics.read)                                                                    | `ADM-REGISTRATIONS`          | Implemented | D     | Live        |
| `/analytics/subscriptions`                               | page          | admin (subscriptions.analytics.read)                                                            | `ADM-SUBSCRIPTION-ANALYTICS` | Implemented | D     | Live        |
| `/audit`                                                 | page          | admin (audit.read, audit.export for export)                                                     | `ADM-AUDIT`                  | Implemented | D     | Live        |
| `/invoices`                                              | page          | admin (financial-documents.read)                                                                | `ADM-INVOICES`               | Implemented | D     | Live        |
| `/invoices/[invoiceId]`, `/invoices/[invoiceId]/receipt` | page          | admin (financial-documents.read)                                                                | `ADM-INVOICE-DETAIL`         | Implemented | D     | Live        |
| `/kyc`                                                   | page          | admin (kyc.read)                                                                                | `ADM-KYC`                    | Implemented | D     | Live        |
| `/kyc/[verificationId]`                                  | page          | admin (kyc.read)                                                                                | `ADM-KYC-DETAIL`             | Implemented | D     | Live        |
| `/payments`                                              | page          | admin (payments.read)                                                                           | `ADM-PAYMENTS`               | Implemented | D     | Live        |
| `/payments/[paymentId]`                                  | page          | admin (payments.read)                                                                           | `ADM-PAYMENT-DETAIL`         | Implemented | D     | Live        |
| `/plans (edit drawer; optional ?edit={planId})`          | page          | admin (subscriptions.read; subscriptions.plans.manage for writes)                               | `ADM-PLANS`                  | Implemented | D     | Live        |
| `/providers`                                             | page          | admin (payments.read, payments.manage for activation)                                           | `ADM-PROVIDERS`              | Implemented | D     | Live        |
| `/reference-data?tab={countries\|languages\|currencies}` | page          | admin                                                                                           | `ADM-REFERENCE-DATA`         | Implemented | D     | Live        |
| `/roles`                                                 | page          | admin (demo)                                                                                    | `ADM-ROLES`                  | Implemented | D     | Demo        |
| `/roles/[roleId] and /roles/new`                         | page          | admin (demo)                                                                                    | `ADM-ROLE-EDIT`              | Implemented | D     | Demo        |
| `/security`                                              | page          | admin (own account)                                                                             | `ADM-ACCOUNT-SECURITY`       | Implemented | B     | Live        |
| `/subscriptions`                                         | page          | admin (subscriptions.read)                                                                      | `ADM-SUBSCRIPTIONS`          | Implemented | D     | Live        |
| `/subscriptions/[subscriptionId]`                        | page          | admin (subscriptions.read; subscriptions.manage for actions)                                    | `ADM-SUBSCRIPTION-DETAIL`    | Implemented | D     | Live        |
| `/subscriptions/allocate`                                | page          | admin (subscriptions.allocate, subscriptions.read for plans, users.read for stakeholder search) | `ADM-ALLOCATE`               | Implemented | D     | Live        |
| `/system-health`                                         | page          | admin                                                                                           | `ADM-SYSTEM-HEALTH`          | Implemented | D     | Demo        |
| `/users`                                                 | page          | admin (users.read)                                                                              | `ADM-USERS`                  | Implemented | D     | Live        |
| `/users/[userId]`                                        | page          | admin (users.read; users.manage for actions)                                                    | `ADM-USER-DETAIL`            | Implemented | D     | Live        |

Account security and export redemption are supporting routes outside the 62 design records. Published payment reads have partial design coverage. Role management and system health use labelled examples.

## Proposed route additions

| Route                                                                          | App   | Screen                                                                    | Unblocked?                                                                   | Notes                                                                                                                       |
| ------------------------------------------------------------------------------ | ----- | ------------------------------------------------------------------------- | ---------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| `/forgot-password`                                                             | user  | `AUTH-FORGOT-PASSWORD`, `AUTH-RESET-PASSWORD`                             | Done (Trello FE-UI-020)                                                      | Email, then code and new password, then done: in-page states; never reveals whether an account exists.                      |
| `/reset-password`                                                              | user  | —                                                                         | Not added (Trello FE-UI-020)                                                 | Design `ad9386e` replaced the reset link and URL token with an emailed code on `/forgot-password`.                          |
| `/preferences`                                                                 | user  | `USR-PREFERENCES`                                                         | Done (Trello FE-UI-007): theme only                                          | Theme is live; language and notifications are preview-only (DR-090).                                                        |
| `/wallet`                                                                      | user  | `USR-WALLET`, `USR-WALLET-TOP-UP`                                         | No: balance read model and per-intent return URLs missing                    | Composition only (FE-UI-011, `features/wallet`); no navigation item until unblocked.                                        |
| `/verification`                                                                | user  | `USR-VERIFICATION`                                                        | Done (CAF-FE-006)                                                            | Live authenticated route and canonical provider return; status remains backend-authoritative.                               |
| `/billing/invoices/[invoiceId]`, `/billing/receipts/[receiptId]`               | user  | `USR-INVOICE-DETAIL`, `USR-RECEIPT-DETAIL`                                | Yes: owner-scoped reads ([DR-160](./discrepancy-register.md#dr-160))         | Live customer detail routes; print is CSS, not a route; PDF request UI is separately pending.                               |
| `/analytics/registrations`                                                     | admin | `ADM-REGISTRATIONS`                                                       | Done (CAF-FE-010)                                                            | Live metrics/trend and paged registered-user drilldown; search remains unsupported.                                         |
| `/analytics/active-users`, `/analytics/payments`, `/analytics/subscriptions`   | admin | `ADM-ACTIVE-USERS`, `ADM-PAYMENT-ANALYTICS`, `ADM-SUBSCRIPTION-ANALYTICS` | Done (CAF-FE-011, CAF-FE-013, CAF-FE-017)                                    | All live; amounts never combined across currencies; drill-downs carry only filters the destination list supports.           |
| `/users`, `/users/[userId]`                                                    | admin | `ADM-USERS`, `ADM-USER-DETAIL` (+ `ADM-STEP-UP` dialog)                   | Yes                                                                          | Live backend integration (CAF-FE-008); unsupported fields and filters stay unavailable.                                     |
| `/roles`, `/roles/new`, `/roles/[roleId]`                                      | admin | `ADM-ROLES`, `ADM-ROLE-EDIT`                                              | No: permission model missing                                                 | Published on demo data (`roles-demo.tsx`); the editor stays read-only (DR-073).                                             |
| `/kyc`, `/kyc/[verificationId]`                                                | admin | `ADM-KYC`, `ADM-KYC-DETAIL`                                               | Yes                                                                          | Live read-only monitoring (CAF-FE-009); provider refresh remains unavailable.                                               |
| `/payments`, `/payments/[paymentId]`                                           | admin | `ADM-PAYMENTS`, `ADM-PAYMENT-DETAIL`                                      | Done (CAF-FE-012)                                                            | Live read-only inventory/detail with server filters and opaque cursor pagination.                                           |
| `/invoices`, `/invoices/[invoiceId]`                                           | admin | `ADM-INVOICES`, `ADM-INVOICE-DETAIL`                                      | Yes: `financial-documents.read` ([DR-160](./discrepancy-register.md#dr-160)) | Live list/detail plus `/invoices/[invoiceId]/receipt`; receipt reads use their own authoritative id.                        |
| `/subscriptions`, `/subscriptions/allocate`, `/subscriptions/[subscriptionId]` | admin | `ADM-SUBSCRIPTIONS`, `ADM-ALLOCATE`, `ADM-SUBSCRIPTION-DETAIL`            | Done                                                                         | `SubscriptionsLive`, live detail and `AllocateLive`; static `allocate` wins over `[id]`. Unsupported actions stay explicit. |
| `/plans`                                                                       | admin | `ADM-PLANS`                                                               | Done                                                                         | `PlansLive` with live list/create/update/activation; unsupported capabilities stay explicit.                                |
| `/providers`                                                                   | admin | `ADM-PROVIDERS`                                                           | Yes: payment-provider list and activation                                    | Live directory and step-up activate/deactivate; configure/test unavailable (CAF-FE-023).                                    |
| `/reference-data`                                                              | admin | `ADM-REFERENCE-DATA`                                                      | Yes: three read-only catalogues                                              | Live authenticated BFF reads with URL-backed `?tab=`, `?q=`, `?page=` and client-side filtering/pagination.                 |
| `/audit`, `/system-health`                                                     | admin | `ADM-AUDIT`, `ADM-SYSTEM-HEALTH`                                          | Audit/export yes; system health no                                           | Audit and asynchronous export are live; system health is published on demo data.                                            |

The admin forbidden state (`ADM-FORBIDDEN`) is **not** a route: it renders inside the shell on the requested URL when an admitted administrator receives `403` from the backend. Trello FE-UI-012 added the reusable `AdminForbidden` and `AdminStepUpDialog` (see [admin-patterns.md](./admin-patterns.md)); `/` is the live overview with independent states for each backend-owned panel.

Trello FE-UI-021 corrected design fidelity across every admin route and composition without adding a route or navigation item: the published routes above keep their paths, query keys and URL filters, and preview compositions stay unlinked. Per-screen results are in [admin-portal-fidelity-correction.md](./admin-portal-fidelity-correction.md).

The work item "Complete Admin Portal Route Coverage and Introduce Demo Data Integration Indicators" published every admin destination above. The sidebar filters published items using effective permissions, detail routes activate their parent and show breadcrumbs, and each non-live page carries an integration-status indicator. The route-by-route data source and integration ticket are in [admin-demo-data-policy.md](./admin-demo-data-policy.md).

Invoice and receipt print layouts (`PrintInvoice`, `PrintReceipt`, Trello FE-UI-018) are **not** routes: the document sheet prints from its live detail route with browser print CSS. Billing history links only real backend document ids; purchase detail and wallet remain unlinked where their contracts provide none ([DR-160](./discrepancy-register.md#dr-160), [DR-162](./discrepancy-register.md#dr-162)). Backend PDF generation is distinct and its frontend request/redemption remains pending.

## Existing routes and surfaces without a reference design

These are live and must keep working. Restyle them with the new primitives; do not invent new patterns.

| Route / surface                                                                                                                 | App    | What it does                            | Treatment                                                                                 |
| ------------------------------------------------------------------------------------------------------------------------------- | ------ | --------------------------------------- | ----------------------------------------------------------------------------------------- |
| `/billing/purchases/[purchaseId]` bank-transfer instructions, blocked/underpaid warnings                                        | user   | Purchase status with polling            | Closest reference is `USR-PURCHASE-DETAIL`; compose from `Card`, `KeyValueList`, `Alert`. |
| `/billing/checkout` bank-transfer instructions and provider-redirect fallback                                                   | user   | Post-purchase payment guidance          | Same primitives; keep `provider-redirect.tsx` HTTPS-only rule.                            |
| `/billing/checkout/return` (hint-free return)                                                                                   | user   | Provider return without an outcome hint | Uses the `USR-CHECKOUT-RESULT` template.                                                  |
| `/` → `/dashboard` redirect                                                                                                     | user   | Redirect                                | Unchanged.                                                                                |
| Confirmation dialogs: cancel at period end, password change, 2FA disable/regenerate proof, passkey rename/remove, passkey added | user   | Existing workflow dialogs               | Rebuild on the new `Dialog`; copy and guards unchanged.                                   |
| `loading.tsx` / `error.tsx` (dashboard, profile)                                                                                | user   | Route-level loading and error           | `Skeleton` and `ErrorState`; no reference exists.                                         |
| Public `not-found.tsx`                                                                                                          | public | 404 page                                | Restyle with tokens; dashboards have no `not-found.tsx` today and should gain one.        |
| `/robots.txt`, `/sitemap.xml`, `/api/**` BFF and health routes                                                                  | all    | Infrastructure                          | Out of scope and unchanged; update `sitemap.ts` only when public routes change.           |

## Navigation changes implied by the reference

| Portal | Today (`src/config/navigation.ts`)                                   | Reference                                                                                                                        | Recommendation                                                                                                                                   |
| ------ | -------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------ |
| User   | Overview, Profile, Verification, Billing, Security, Preferences      | Overview, Profile, Verification, Wallet, Billing, Security, Preferences; mobile tab bar Home, Wallet, Billing, Security, Account | Verification is live. Add Wallet only when its route exists; the tab bar uses the items that exist ([DR-023](./discrepancy-register.md#dr-023)). |
| Admin  | Published destinations filtered by permission                        | Grouped Analytics, Operations and Platform links                                                                                 | Detail routes highlight the parent. Roles and System Health are demos.                                                                           |
| Public | Home, Features, Pricing, About, Contact, Blog; footer Privacy, Terms | Product (home), Features, Pricing, About, Blog, Contact; footer Product / Company / Legal columns                                | Adopt; content stays in `apps/public-portal/src/config/site.ts`.                                                                                 |

## Live admin dashboard, providers and export routes

- `/` displays live administrative panels independently. Payment volume and
  MRR retain separate amounts for each reported currency.
- `/providers` lists providers with `payments.read`. Activation changes
  require `payments.manage` and fresh authenticator confirmation. Active and
  Inactive describe administrative enablement.
- `/audit` requires `audit.read` for history and `audit.export` to request an
  asynchronous export. ExportReady links to `/exports/[exportId]`.
- `/exports/{exportId}` polls in-progress exports and redeems completed files
  through the authenticated download BFF. It validates the private redirect and returns a short-lived destination to the client.
