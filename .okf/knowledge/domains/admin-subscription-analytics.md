---
type: domain
title: Admin Subscription Analytics
description:
  Live subscription KPIs, MRR/ARR per currency, timeline, renewals, plan and
  status breakdowns, and modal record drill-downs in the admin portal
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
    packages/api-client/src/reference-data/**,
    apps/admin-portal/src/app/api/v1/reference-data/currencies/**,
  ]
sources:
  - kind: file
    path: docs/architecture/admin-subscription-analytics.md
generated: { at: "2026-12-05T00:00:00Z", by: human }
status: stable
---

`/analytics/subscriptions` (CAF-FE-017, `subscriptions.analytics.read`) reads
`summary`, `timeline`, `renewals`, `plans` and `statuses` through one
allowlisted BFF route (`/api/v1/admin/subscriptions/analytics/[report]`),
which also serves the `subscriptions` and `renewal-records` drill-downs
(`Metric`/`Status`/`Outcome`, `Cursor`, `Limit` 1–100; backend also requires
`subscriptions.read`). The BFF validates `From`/`To` (inclusive UTC `DateOnly`, both or
neither, ordered, at most 366 days), non-empty GUID `PlanId`/`TenantId`/
`CurrencyId`, exact `OwnerType` (`Stakeholder`|`Tenant`) and the timeline
`Interval`; it drops other parameters and passes 401/403 through.

- Never recompute: counts, `renewalSuccessRate`, plan `percentage`, MRR and
  ARR are backend values. Renewal rates are `number | null`: `null` (no
  terminal renewals) is "not available"; check `=== null`, never coerce it,
  and show a real 0 as 0%.
- Revenue is decimal **minor** units per currency (yearly ÷ 12, fractional);
  round to a whole minor unit for display only (`analytics-money.ts`) and
  scale with the currency directory's `minorUnitExponent` (a `null` exponent
  shows raw minor units with the code, never a guessed scale). Never
  sum across currencies: no selection + several currencies means tiles ask
  for a currency and per-currency figures are listed; a missing currency
  row is "no recurring revenue", never zero. Placeholder (previous-filter)
  data never shows amounts under a newly selected currency.
- URL keeps `range`/`from`/`to`, `interval`, `plan`, `owner`, `tenant` and
  `currencyId` (backend ids, never ISO codes); invalid values are dropped.
  Options come from shared directories: plans (admin plan directory), tenants
  (`/api/v1/admin/tenants`, `tenants.read`, first 100; soft-deleted tenants
  stay selectable by URL as "Selected tenant") and currencies
  (`/api/v1/reference-data/currencies`, recognized incl. deactivated).
- Drill-downs open one records dialog, never another page. The backend
  selects records with the reports' predicates, so `totalCount` equals the
  figure: never filter or count rows in the browser. Bars/points use the
  bucket's days clamped to the reporting range (`bucketRange`); legends the
  whole range. Reads are `enabled` only while open, the body is keyed by
  `drillDownKey` (paging resets per figure), placeholder figures are not
  selectable, and 403 means record access (`subscriptions.read`) is missing.
  `/subscriptions` cannot reproduce a figure (current status only, no date,
  tenant or currency filter), so there is no "view all" link.
- Errors branch on problem codes (`validation_failed`, `currency_not_found`)
  with a status fallback and show the request and trace ids.
- The status donut shows backend statuses with semantic colours; cancel at
  period end is a flag counted under Active, never a status. Failed reads
  show error states; no demo fallback exists.
