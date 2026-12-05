---
type: domain
title: Admin Subscription Analytics
description:
  Live subscription KPIs, MRR/ARR per currency, timeline, renewals and plan
  breakdown in the admin portal
resource: okf://knowledge/domains/admin-subscription-analytics
tags: [constraint, admin, analytics, subscriptions, revenue, react-query]
governance: constraint
code_refs:
  [
    apps/admin-portal/src/app/analytics/subscriptions/**,
    apps/admin-portal/src/app/api/v1/admin/subscriptions/analytics/**,
    apps/admin-portal/src/features/admin-subscription-analytics/**,
    apps/admin-portal/src/features/admin-analytics-shared/analytics-money.ts,
    packages/api-client/src/admin-subscription-analytics/**,
    packages/api-react/src/admin-subscription-analytics/**,
  ]
sources:
  - kind: file
    path: docs/architecture/admin-subscription-analytics.md
generated: { at: "2026-12-05T00:00:00Z", by: human }
status: stable
---

`/analytics/subscriptions` (CAF-FE-017, `subscriptions.analytics.read`) reads
`summary`, `timeline`, `renewals` and `plans` through one allowlisted BFF route
(`/api/v1/admin/subscriptions/analytics/[report]`, which also serves
`statuses`). The BFF validates `From`/`To` (inclusive UTC `DateOnly`, both or
neither, ordered, at most 366 days), non-empty GUID `PlanId`/`TenantId`/
`CurrencyId`, exact `OwnerType` (`Stakeholder`|`Tenant`) and the timeline
`Interval`; it drops other parameters and passes 401/403 through.

- Never recompute: counts, `renewalSuccessRate`, plan `percentage`, MRR and
  ARR are backend values. A rate without completed renewals is "not
  available", not 0%.
- Revenue is decimal **minor** units per currency (yearly ÷ 12, fractional);
  round to a whole minor unit for display only (`analytics-money.ts`). Never
  sum across currencies: no selection + several currencies means tiles ask
  for a currency and per-currency figures are listed; a missing currency
  row is "no recurring revenue", never zero. Placeholder (previous-filter)
  data never shows amounts under a newly selected currency.
- URL keeps `range`/`from`/`to`, `interval`, `plan`, `owner` and `currencyId`
  (a backend id, never an ISO code); invalid values are dropped. Plan options
  come from the admin plan directory; currency options from plan currencies
  and reported revenue.
- Drill-downs go to `/subscriptions` through its own serializer and carry only
  `plan`, `owner` and `status=Active`; that list has no date, currency,
  past-due, cancel-at-period-end or renewal-outcome filter.
- The statuses report is not rendered (no status chart in the approved
  design). Failed reads show error states; no demo fallback exists.
