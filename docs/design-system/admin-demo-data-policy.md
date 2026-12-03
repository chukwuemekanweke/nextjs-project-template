# Admin Portal demo data policy

Every Admin Portal sidebar destination is now a working page. Most of the
pages are still waiting for a backend capability. Those pages run on
**intentional, deterministic sample data**, and they say so on the page. This
document defines how demo data may be used, and lists the data source of
every admin route.

## Integration status

`IntegrationStatus` (`apps/admin-portal/src/components/integration-status`)
has one of three values:

| Status    | Meaning                                                   | Page indicator                                             |
| --------- | --------------------------------------------------------- | ---------------------------------------------------------- |
| `live`    | Every figure, record and action uses the real backend.    | None.                                                      |
| `partial` | Some sections are live; others are sample or unavailable. | Amber plug icon: "API integration partially complete".     |
| `demo`    | The whole page uses sample data; actions are simulated.   | Amber flask icon: "API integration pending — sample data". |

`IntegrationStatusIndicator` sits beside the page title (via
`AdminPageHeader`). It is a button that opens a popover. It works with a
click, a tap, or Enter/Space, closes on Escape, and never depends on hover.
Its accessible name is the label above. The popover gives the explanation.

A page's status is not a prop on the screen. Only `*-demo.tsx` compositions
render `DemoDataScope`, which sets the status for everything below it. A live
composition therefore cannot show a demo indicator, and a demo composition
cannot render without one.

## Rules

1. **Choose demo data at the route.**
   - A page imports either a `*-live` composition or a `*-demo` composition,
     never both.
   - Demo data is never a fallback: `apiResponse ?? demoData` and
     `try { live } catch { return demoData }` are prohibited.
   - A live page whose API fails shows its error state, not sample data.
2. **Isolate the modules.**
   - Each feature keeps its sample records in `*-demo-data.ts` and its
     composition in `*-demo.tsx`.
   - Demo modules never import `@template/api-client`, `@/lib`, `fetch`, or a
     test fixture (`*.fixtures.ts`).
   - Live modules never import demo modules.
   - `features/admin-preview-boundaries.test.ts` checks all of these rules by
     scanning the source and by rendering the routes.
3. **Make sample records recognisable.**
   - Identifiers start with `demo-` (for example `demo-subscription-004` and
     `demo-invoice-0007`); document numbers start with `DEMO-`.
   - Email addresses use `example.com`, `example.test` or `example.invalid`.
   - Organisations and providers are fictional (Demo Mail, Sample Gateway).
   - No real customer data and no real credentials are used.
4. **Keep the data consistent.**
   - `features/admin-demo-shared` holds one seed of tenants, users, plans,
     providers, subscriptions and payments.
   - The reporting window ends `2026-11-30`, so every demo page reports the
     same deterministic period.
   - A subscription's detail, its invoices and its receipts describe the same
     records.
   - Subscriber counts on plans match the subscription analytics.
5. **Never link demo pages to live detail.**
   - A sample identifier is never passed to a live detail route or endpoint:
     `/users/[userId]`, `/payments/[paymentId]` or `/kyc/[verificationId]`.
   - Demo invoices have no payment link.
6. **Simulate or disable actions.**
   - A simulated action changes only local state. It shows a "Demonstration
     only" notice that says nothing real changed.
   - Other actions are unavailable and give a reason.
   - Demo pages never request MFA codes or step-up proofs, never send email,
     never issue documents, never run provider operations or health checks,
     and never export.
7. **Disclose sensitive pages.**
   - Financial, security and operational pages also show a visible
     sample-data disclosure under the header.
   - Invoice and receipt documents carry the watermark
     **"SAMPLE — NOT A VALID INVOICE OR RECEIPT"** on screen and in print.
8. **Keep security unchanged.**
   - Every route stays behind `proxy.ts` and the required admin role.
   - No fake backend endpoint is published.
   - Live workflows keep their real MFA step-up.

## Replacing demo data with an API

When an integration ticket lands:

1. Add a `*-live.tsx` composition that uses `@template/api-react` hooks.
2. Change the route to import the live composition.
3. Delete the demo modules for that route. If any section stays unsupported,
   wrap it with `DemoDataScope status="partial"` and keep its sample data
   clearly marked.
4. Update the inventory below and in
   `features/admin-preview-boundaries.test.ts`.

## Route inventory

| Route                             | Design reference             | Publication status | Data source                                  | Integration status | Integration ticket                 |
| --------------------------------- | ---------------------------- | ------------------ | -------------------------------------------- | ------------------ | ---------------------------------- |
| `/`                               | `AdminDashboard`             | Published          | Demo (`admin-dashboard-demo-data.ts`)        | demo               | CAF-FE-021                         |
| `/analytics/registrations`        | `AdminRegistrations`         | Published          | Live API                                     | live               | CAF-FE-010 (done)                  |
| `/analytics/active-users`         | `AdminActiveUsers`           | Published          | Live API                                     | live               | CAF-FE-011 (done)                  |
| `/analytics/payments`             | `AdminPaymentAnalytics`      | Published          | Demo (`payment-analytics-demo-data.ts`)      | demo               | CAF-FE-013                         |
| `/analytics/subscriptions`        | `AdminSubscriptionAnalytics` | Published          | Demo (`subscription-analytics-demo-data.ts`) | demo               | CAF-FE-017                         |
| `/users`                          | `AdminUsers`                 | Published          | Live API                                     | live               | CAF-FE-008 (done)                  |
| `/users/[userId]`                 | `AdminUserDetail`            | Published          | Live API                                     | live               | CAF-FE-008 (done)                  |
| `/roles`                          | `AdminRoles`                 | Published          | Demo (`roles-demo-data.ts`)                  | demo               | None: no role API (DR-073)         |
| `/roles/new`                      | `AdminRoleEdit`              | Published          | Demo (`roles-demo-data.ts`), read-only       | demo               | None: no role API (DR-073)         |
| `/roles/[roleId]`                 | `AdminRoleEdit`              | Published          | Demo (`roles-demo-data.ts`), read-only       | demo               | None: no role API (DR-073)         |
| `/kyc`                            | `AdminKyc`                   | Published          | Live API                                     | live               | CAF-FE-009 (done)                  |
| `/kyc/[verificationId]`           | `AdminKycDetail`             | Published          | Live API                                     | live               | CAF-FE-009 (done)                  |
| `/payments`                       | `AdminPayments`              | Published          | Live API                                     | live               | CAF-FE-012 (done)                  |
| `/payments/[paymentId]`           | `AdminPaymentDetail`         | Published          | Live API                                     | live               | CAF-FE-012 (done)                  |
| `/invoices`                       | `AdminInvoices`              | Published          | Demo (`invoices-demo-data.ts`)               | demo               | BE-DS-007 (no invoice API, DR-160) |
| `/invoices/[invoiceId]`           | `AdminInvoiceDetail`         | Published          | Demo, watermarked                            | demo               | BE-DS-007 (no invoice API, DR-160) |
| `/invoices/[invoiceId]/receipt`   | `AdminInvoiceDetail` receipt | Published          | Demo, watermarked                            | demo               | BE-DS-007 (no invoice API, DR-160) |
| `/subscriptions`                  | `AdminSubscriptions`         | Published          | Demo (`subscriptions-demo-data.ts`)          | demo               | CAF-FE-015                         |
| `/subscriptions/[subscriptionId]` | `AdminSubscriptionDetail`    | Published          | Demo, simulated actions                      | demo               | CAF-FE-015                         |
| `/subscriptions/allocate`         | `AdminAllocate`              | Published          | Demo, simulated allocation                   | demo               | CAF-FE-016                         |
| `/plans`                          | `AdminPlans`                 | Published          | Demo, simulated save                         | demo               | CAF-FE-014                         |
| `/providers`                      | `AdminProviders`             | Published          | Demo, simulated switch                       | demo               | CAF-FE-023                         |
| `/reference-data`                 | `AdminReferenceData`         | Published          | Demo (`reference-data-demo-data.ts`)         | demo               | None: no admin reference-data read |
| `/audit`                          | `AdminAudit`                 | Published          | Demo, synthetic events, export disabled      | demo               | CAF-FE-022                         |
| `/system-health`                  | `AdminSystemHealth`          | Published          | Demo, refresh disabled                       | demo               | None: no monitoring source         |
| `/sign-in`                        | `AdminSignIn`                | Published          | Live authentication                          | live               | Done                               |

The sidebar lists the 16 destinations in reference order. Detail and child
routes keep their parent item active and show a breadcrumb trail:

- **Dashboard.**
- **Analytics:** Registrations, Active users, Payment analytics,
  Subscription analytics.
- **Operations:** Users, Roles & permissions, KYC monitoring, Payments,
  Invoices, Subscriptions, Plans.
- **Platform:** Providers, Reference data, Audit history, System health.
