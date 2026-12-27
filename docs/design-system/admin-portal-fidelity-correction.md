# Admin Portal design-system fidelity correction (FE-UI-021)

[Design system index](README.md) · [Documentation index](../README.md)

Canonical source: `Project-Template-Design-System` at revision `ad9386e`
(`0-foundations`, `4-admin-portal`, `5-invoices-and-receipts`). Every Admin
Portal screen, published and preview-only, was compared with its reference at
desktop 1440×900, tablet 834×1112 and phone 390×844, in light and dark themes.
Before and after captures are kept outside the repository.

Live integrations (CAF-FE-008 to 012: query keys, BFF, MFA step-up, URL
filters, pagination) and the preview boundaries are unchanged. No routes,
navigation items, chart dependencies or production data were added.

## Shared corrections

- **Shell:** the reference navigation icons, and the sidebar identity
  ("Administrator / Privileged session", DR-027). Breadcrumb ancestors no
  longer truncate early (this also fixes the User Portal).
- **Charts:** reference axes, area fills, grouped bars, donut with legend,
  header legends, and tooltips. Period selection uses a roving tabindex (one
  tab stop; arrows, Home and End move; Enter or Space toggles), and every
  value is in a visually hidden data table. No new chart dependency.
- **KPIs:** the label sits centred on the icon tile. Amounts use reference
  currency forms (`₦15,000`, `₦6.4M`), and the exact amount is still
  announced and shown on hover.
- **Lists:** a toolbar card with no title, a hidden-label search
  (`AdminListSearch`), chip filters ("Status: Any"), and unlabelled action
  columns (`hideHeader`). References are mono and shortened
  (`AdminReference`); table dates are short (`25 Nov 10:32`) with the full
  UTC time announced.
- **Records:** plain detail headers, with a card only when a profile avatar
  leads. Status timelines are connected (`AdminTimeline`), and side cards
  use right-aligned key/value rows.
- **Copy:** technical API wording was removed from user-facing text
  ("Not available yet.", "Filtering is not available yet.").

## Matrix

| Screen                 | Reference                                            | Route or composition       | Before issues                                                   | Corrections                                                     | Desktop | Mobile | Themes | Remaining deviations                                                         | Status |
| ---------------------- | ---------------------------------------------------- | -------------------------- | --------------------------------------------------------------- | --------------------------------------------------------------- | ------- | ------ | ------ | ---------------------------------------------------------------------------- | ------ |
| Shell & mobile menu    | `AdminDashboard`, `AdminMobileMenuMobile`            | `admin-layout-shell`       | Generic icons; no sidebar identity; truncated breadcrumbs       | Reference icons, identity footer, breadcrumb fix                | Pass    | Pass   | Pass   | No global search; collapse toggle kept (DR-084); nav lists only built routes | Done   |
| Sign in & step-up      | `AdminSignIn`, `AdminStepUp`                         | `/sign-in`, step-up dialog | None material                                                   | Copy only                                                       | Pass    | Pass   | Pass   | MFA step-up unchanged by design                                              | Done   |
| Dashboard              | `AdminDashboard`                                     | `/`                        | Line instead of area chart; no legends or axes; wrong KPI label | Area chart, axes, legends, MRR KPI, KYC summary action          | Pass    | Pass   | Pass   | Subscriptions and providers actions omitted (no routes)                      | Done   |
| Registrations          | `AdminRegistrations`                                 | `/analytics/registrations` | No axes or area; selection not keyboard-roving                  | Area chart, axes, roving selection, hidden data table           | Pass    | Pass   | Pass   | Today/week/month figures hidden when not reported; search when supported     | Done   |
| Active users           | `AdminActiveUsers`                                   | `/analytics/active-users`  | Same as registrations; tablet overflow                          | Same chart work; `min-w-0` on list cards                        | Pass    | Pass   | Pass   | Relative "Today" replaced by an exact UTC time                               | Done   |
| Payment analytics      | `AdminPaymentAnalytics`                              | preview composition        | Breakdown tables not keyboard-scrollable on phones (DR-174)     | Grouped bars, donut, stacked breakdowns on phones               | Pass    | Pass   | Pass   | —                                                                            | Done   |
| Subscription analytics | `AdminSubscriptionAnalytics`                         | preview composition        | No donut; KPI rows unbalanced                                   | Area MRR chart, "Active by plan" donut, balanced KPI rows       | Pass    | Pass   | Pass   | —                                                                            | Done   |
| Users                  | `AdminUsers`                                         | `/users`                   | Labelled selects; swapped disabled flags; titled card           | Chips, hidden-label search, short dates; flag fix               | Pass    | Pass   | Pass   | —                                                                            | Done   |
| User detail            | `AdminUserDetail`                                    | `/users/[userId]`          | Minor spacing                                                   | Inline role select                                              | Pass    | Pass   | Pass   | Breadcrumb ends "User details", not the name                                 | Done   |
| KYC monitoring         | `AdminKyc`                                           | `/kyc`                     | Labelled selects; long references                               | Chips, search, `AdminReference`, short dates                    | Pass    | Pass   | Pass   | —                                                                            | Done   |
| KYC detail             | `AdminKycDetail`                                     | `/kyc/[verificationId]`    | Timeline without connector; history card stretched              | `AdminTimeline`, top-aligned grid                               | Pass    | Pass   | Pass   | —                                                                            | Done   |
| Payments               | `AdminPayments`                                      | `/payments`                | Page overflow on tablet; raw statuses                           | Toolbar pattern, references, humanised statuses                 | Pass    | Pass   | Pass   | Export CSV omitted where not wired                                           | Done   |
| Payment detail         | `AdminPaymentDetail`                                 | `/payments/[paymentId]`    | Carded header; event names broken mid-word                      | Plain mono header, timeline, nowrap short dates                 | Pass    | Pass   | Pass   | "Copy link" omitted; amounts keep the currency code                          | Done   |
| Invoices               | `AdminInvoices`                                      | preview composition        | Long amounts; no avatars                                        | Compact KPIs, avatar customers, references                      | Pass    | Pass   | Pass   | Preview-only (DR-160)                                                        | Done   |
| Invoice detail & print | `AdminInvoiceDetail`, `PrintInvoice`, `PrintReceipt` | preview composition        | Carded header; side card wrapping                               | Plain header, right-aligned side card, same-year billing period | Pass    | Pass   | Pass   | Resend and PDF disabled with reason                                          | Done   |
| Subscriptions          | `AdminSubscriptions`                                 | preview composition        | No owner avatars; wrapped emails                                | Avatar or tenant tile, truncated secondary line                 | Pass    | Pass   | Pass   | —                                                                            | Done   |
| Subscription detail    | `AdminSubscriptionDetail`                            | preview composition        | Long KPI values; solid danger action                            | Compact KPIs, short period with year beneath, outline danger    | Pass    | Pass   | Pass   | "Retry fulfillment" only when supported                                      | Done   |
| Allocate               | `AdminAllocate`                                      | preview composition        | Plain radio list for users                                      | Selectable person rows (native radios)                          | Pass    | Pass   | Pass   | —                                                                            | Done   |
| Plans                  | `AdminPlans`                                         | preview composition        | Titled card                                                     | Untitled card, hidden action header                             | Pass    | Pass   | Pass   | Pricing note omitted (unverifiable)                                          | Done   |
| Roles & role edit      | `AdminRoles`, `AdminRoleEdit`                        | preview compositions       | Search field labelled; solid delete                             | Hidden-label member search, outline delete, read-only hint      | Pass    | Pass   | Pass   | "Takes effect on next request" note omitted                                  | Done   |
| Providers              | `AdminProviders`                                     | preview composition        | Single table                                                    | Payment and service provider cards with icon rows               | Pass    | Pass   | Pass   | Authenticator warning omitted                                                | Done   |
| Reference data         | `AdminReferenceData`                                 | preview composition        | Titled card; labelled search                                    | Untitled card, tabs, hidden-label search, reference description | Pass    | Pass   | Pass   | "Seeded at deploy time" not stated (unverifiable)                            | Done   |
| Audit history          | `AdminAudit`                                         | preview composition        | Labelled search; no export icon                                 | Hidden-label search, Export CSV with icon                       | Pass    | Pass   | Pass   | —                                                                            | Done   |
| System health          | `AdminSystemHealth`                                  | preview composition        | Table instead of tiles                                          | Service tiles with latency, uptime and last check               | Pass    | Pass   | Pass   | Grafana link and "proposed screen" banner omitted                            | Done   |
| Forbidden              | `AdminForbidden`                                     | `AdminForbidden`           | None material                                                   | —                                                               | Pass    | Pass   | Pass   | —                                                                            | Done   |

## Accepted deviations

- **Money format.** Detail tables and documents keep `formatMoney`
  ("NGN 15,000.00") because it is shared with the User Portal; only KPI tiles
  use the reference symbol form.
- **Navigation.** Superseded by the route coverage work item: all 16
  reference destinations are published, and the compositions that were
  preview-only above are now routes on deliberate sample data, each marked by
  an integration-status indicator. See
  [admin-demo-data-policy.md](./admin-demo-data-policy.md) and
  `features/admin-preview-boundaries.test.ts`.
- **Unverifiable notes.** Reference notes that would state unverified
  behaviour are omitted.
