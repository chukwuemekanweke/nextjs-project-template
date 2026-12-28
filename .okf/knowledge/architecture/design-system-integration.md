---
type: architecture
title: Design System Integration
description: Pinned design source, screen inventory, and rules for FE-UI redesign tickets
resource: okf://knowledge/architecture/design-system-integration
tags: [constraint, architecture, ui, design-system, redesign]
governance: constraint
code_refs:
  [
    docs/design-system/**,
    packages/ui-core/**,
    packages/dashboard-ui/**,
    packages/public-ui/**,
    packages/forms/**,
    apps/*/src/app/**,
    apps/*/src/components/**,
  ]
sources:
  - kind: file
    path: docs/design-system/screen-inventory.json
  - kind: file
    path: docs/design-system/design-source-manifest.json
generated: { at: "2026-11-25T00:00:00Z", by: human }
status: stable
---

The UI is being redesigned design-first against the Project Template design
system, pinned at commit `ad9386e` of
`chukwuemekanweke/Project-Template-Design-System` (Trello FE-UI-016
regenerated the manifest, DR-083 resolved; earlier tickets' `d23eb85` and
`a7e2a63` pins are kept as `previousPins`). Canonical files are the numbered
directories: `0-foundations` … `5-invoices-and-receipts` (337 screen files,
each mapped to one screen record) and `6-emails` (88 email files, mapped to
the email catalog); `email-pages/` and `project-template-design-html/` are
exports, never extra references. FE-UI-016's visual, accessibility and
responsive results are in `docs/design-system/final-visual-qa.md` (matrix:
`final-visual-qa.json`; per-screen `qa` blocks in the inventory). Detailed
planning lives in `docs/design-system/`; load it only for UI redesign work.

- Before implementing a screen, read its record in
  `docs/design-system/screen-inventory.json` (reference files, states, route,
  backend operations, gaps, roadmap ticket) instead of rediscovering the design
  repository. Keep the record and `discrepancy-register.md` current.
- The design is the visual specification; the backend is the functional one.
  Never render a field, number, state or action the backend cannot provide, and
  never substitute fixtures or mocks for a real or failing API.
- Visual tickets replace presentation only. Hooks, `apps/*/src/lib/*` view and
  workflow logic, BFF routes, `proxy.ts` guards and form schemas stay unchanged
  unless a separate ticket changes them.
- One responsive route per logical screen: no mobile or dark-mode routes;
  business states are not routes. Screens whose backend does not exist get no
  route or navigation item (exception: Admin Portal destinations publish
  deliberate sample data per `admin-demo-data`). They are built as feature-local preview
  compositions in `apps/<portal>/src/features/<feature>` (actions are intents
  through callbacks and render disabled without one), previewed by the app's
  own tests, not by recreating portal screens in the UI workbench (which holds
  shared-component stories only).
- Preview fixtures are colocated `*-preview.fixtures.ts` files beside the
  feature (shared-component story fixtures stay in the workbench), typed with
  `api-client` contracts or feature models, and imported only by tests and
  stories; feature tests fail if production code imports them or adds the
  route early.
- Transactional email designs (`6-emails/`, `email-pages/`; Trello FE-UI-019,
  not roadmap FE-UI-019) are not screens: no screen record, production route
  or Storybook copy. The backend notification module owns production email
  rendering, sending, retries and delivery audit. At backend `886954c8`,
  `NotificationType` has 21 stable values; all have en/fr registry rows and
  template files, and 20 have verified producers (legacy
  `SubscriptionInvoice` has none). The trusted link resolver owns portal URLs
  from validated `Notifications:Email:UserPortalBaseUrl` and
  `AdminPortalBaseUrl`; payloads cannot supply them. Only renewal reminders are
  preference-optional. Remaining BE-DS-008 work is explicitly recorded in the
  handoff rather than inferred from the historical package list.
  `docs/design-system/email-template-catalog.json` is the canonical inventory
  of 23 template contracts. The pinned design commit contains 22 designs; the
  generic `ExportReady` reference was added by merged design PR #1 at
  `b189401a` (handoff:
  `email-notification-handoff.md`). Apps and packages never send email, hold
  provider credentials or mirror `NotificationType`, and they keep CTA
  destination routes stable. An isolated developer-only preview with synthetic
  fixtures and no sending path is allowed but not required.
- Target direction (adopted ticket by ticket, see
  `docs/design-system/migration-roadmap.md`): semantic tokens and
  `next-themes` (landed, `design-tokens-theming`); Radix-based primitives,
  Lucide icons, `DataTable`/`Pager` and chart foundations (landed, see
  `ui-components` and `docs/design-system/shared-components.md`); screen
  migrations next.
- Trello card numbers can differ from roadmap IDs (DR-077: Trello FE-UI-002
  delivered roadmap FE-UI-003; Trello FE-UI-003 delivered most of roadmap
  FE-UI-004–006 and the local part of the FE-UI-002 harness; Trello FE-UI-004
  delivered roadmap FE-UI-008's dashboard chrome — workbench,
  browser-mode and primitive visual tests — while CI wiring, journeys and axe
  automation remain outstanding; Trello FE-UI-005 delivered roadmap
  FE-UI-009/010/011, the marketing site and pricing; Trello FE-UI-006
  delivered roadmap FE-UI-012 and FE-UI-014 plus the `AuthLayout` and `Steps`
  parts of FE-UI-008/006; Trello FE-UI-020 owns roadmap FE-UI-013, password
  reset by email OTP). Treat the current card as authoritative and record the
  mapping rather than renumbering the roadmap. Existing package ownership rules
  (`ui-composition`, `package-dependency-rules`) remain in force; describe the
  current implementation there as each ticket lands.
