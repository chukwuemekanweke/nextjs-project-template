---
type: architecture
title: Admin Portal Demo Data and Integration Status
description:
  How admin routes without an API publish deliberate sample data, mark it with
  an integration-status indicator, and stay isolated from live code
resource: okf://knowledge/architecture/admin-demo-data
tags: [constraint, architecture, admin-portal, demo-data, integration-status]
governance: constraint
code_refs:
  [
    apps/admin-portal/src/components/integration-status/**,
    apps/admin-portal/src/features/admin-demo-shared/**,
    apps/admin-portal/src/features/*/*-demo.tsx,
    apps/admin-portal/src/features/*/*-demo-data.ts,
    apps/admin-portal/src/features/admin-preview-boundaries.test.ts,
    apps/admin-portal/src/config/navigation.ts,
  ]
sources:
  - kind: file
    path: docs/design-system/admin-demo-data-policy.md
generated: { at: "2026-12-03T00:00:00Z", by: human }
status: stable
---

## Rule

All 16 Admin Portal sidebar destinations are published routes. A route whose
admin API does not exist yet renders a `*-demo.tsx` composition on
deterministic sample data. A route with an API renders a `*-live.tsx`
composition. The choice is made in `app/**/page.tsx`. A page never imports
both kinds.

- **No fallback.** Demo data is never a fallback for a missing or failing API
  (`apiResponse ?? demoData` and `catch { return demoData }` are prohibited).
  Live pages show their error state.
- **Status follows the composition.** `IntegrationStatus` is
  `"live" | "partial" | "demo"`. Only demo compositions render `DemoDataScope`
  (`components/integration-status`), which sets the status. `AdminPageHeader`
  then shows `IntegrationStatusIndicator` beside the title: an amber flask for
  demo, an amber plug for partial, nothing for live. The indicator is a
  Popover button (`@template/ui-core`) that works by click, tap and keyboard,
  not hover. Screens take no status prop.
- **Isolation.**
  - Demo modules do not import `@template/api-client`, `@/lib`, `fetch` or
    `*.fixtures.ts`.
  - Live modules do not import demo modules.
  - Sample ids start with `demo-`, document numbers with `DEMO-`, and emails
    use `example.com`, `example.test` or `example.invalid`.
  - Demo pages never link a sample id to a live detail route (users,
    payments, KYC).
- **One seed.** `features/admin-demo-shared` holds one seed: tenants, users,
  plans and providers, in a fixed reporting window
  ending 2026-11-30. Remaining demo features derive from it so that related
  screens agree; the dashboard and providers routes are live and do not consume
  this seed.
- **Actions.** Simulated actions change local state only and show
  `SimulatedActionNotice` ("Demonstration only"). Everything else is
  unavailable and gives a reason. Demo pages never request MFA, step-up
  proofs, email, document issuance, provider operations, health checks or
  export.
- **Disclosures.** Sensitive pages add a sample-data disclosure.
  Only test-only preview fixtures pass the `BillingDocument` sample
  watermark ("SAMPLE — NOT A VALID INVOICE OR RECEIPT"); live documents never
  carry it.
- **Security.** Routes stay behind `proxy.ts` and administrative-role admission. No backend
  endpoint is faked.

## Replacing demo data

To replace a route's demo data:

1. Add the live composition.
2. Switch the route import.
3. Delete that route's demo modules, including shared demo modules no other
   route still uses.
4. Update the inventory in `features/admin-preview-boundaries.test.ts` and in
   `docs/design-system/admin-demo-data-policy.md`.

For a page that is only partly live, use `DemoDataScope status="partial"`.
