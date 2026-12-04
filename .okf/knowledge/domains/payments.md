---
type: domain
title: Payments Domain
description:
  Customer payment capabilities, the read-only admin payment inventory and
  admin payment analytics
resource: okf://knowledge/domains/payments
tags: [context, domain, payments, api]
governance: context
code_refs:
  [
    packages/api-client/src/payments/**,
    packages/api-react/src/payments/**,
    packages/api-client/src/admin-payments/**,
    packages/api-react/src/admin-payments/**,
    apps/admin-portal/src/features/admin-payments/**,
    packages/api-client/src/admin-payment-analytics/**,
    packages/api-react/src/admin-payment-analytics/**,
    apps/admin-portal/src/features/admin-payment-analytics/**,
    apps/admin-portal/src/app/api/v1/admin/payments/**,
  ]
sources:
  - kind: file
    path: packages/api-client/src/payments/operations.ts
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

The payments package contract currently covers paginated wallet transactions,
lookup of a wallet top-up transaction, payment initiation, and payment-provider
activation. Contracts and operation metadata live together under
`api-client/src/payments`; path and query parameters are passed to the shared
transport rather than interpolated by features.

`api-react/src/payments` supplies payment keys, GET query options/hooks, and
mutation options with targeted invalidation. No complete wallet payment
screen/workflow is implemented yet. Subscription checkout is a separate domain
(`domains/subscriptions`) and does not use these wallet operations. Do not describe one as existing or move
product decisions into packages. A future app owns amount-entry UX, redirects,
notifications, authorization presentation, and payment journey state while
reusing these package capabilities.

The distinct `admin-payments` client/query domain owns `payments.read` list,
detail, and provider-directory reads. `/payments` uses an opaque server cursor
with infinite-query append semantics and server-side filters; its URL stores
inclusive UTC days plus backend provider/currency IDs. The detail route renders
only safe current-state, webhook, reconciliation, and fulfillment projections.
There is no general currency directory, so callers must not substitute ISO
codes for `currencyId` or fabricate options. See
`docs/architecture/admin-payment-transactions.md`.

`admin-payment-analytics` (`payments.analytics.read`) owns the five reports
(`summary`, `timeline`, `statuses`, `providers`, `intents`). `From`/`To` are
inclusive UTC `DateOnly` days (maximum 366), never timestamps; one BFF route
(`/api/v1/admin/payments/analytics/[report]`) allowlists reports and validates
every filter. `/analytics/payments` keeps filters in the URL with the same
parameter names as `/payments`, so status, provider, intent and period
drill-downs open an equivalently filtered transactions list. Amounts are never
combined across currencies: the screen reports one currency (the selected
one, else the busiest), names the others, and takes currency options only
from the unfiltered summary. Rates and averages come from the backend; a rate
with no completed payments is "not available", not 0%.
