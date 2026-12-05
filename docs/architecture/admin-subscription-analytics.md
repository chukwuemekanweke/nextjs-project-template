# Admin subscription analytics

CAF-FE-017 publishes the read-only admin report at
`/analytics/subscriptions`. The frontend contract was verified against backend
revision `2b917ff` (`AdminSubscriptionAnalyticsController`, its validators,
the response records and `SubscriptionAnalyticsReadModelRepository`).

## Reads

The browser calls one same-origin BFF route,
`/api/v1/admin/subscriptions/analytics/[report]`, for five reports:
`summary`, `timeline`, `renewals`, `plans` and `statuses`. Each requires
`subscriptions.analytics.read`; the BFF forwards the session's access token
server-side and passes backend 401/403 responses through unchanged.

Query parameters are the backend's names:

| Parameter    | Rule                                                                     |
| ------------ | ------------------------------------------------------------------------ |
| `From`, `To` | Inclusive UTC `DateOnly` days, given together, ordered, at most 366 days |
| `PlanId`     | Optional non-empty GUID                                                  |
| `OwnerType`  | `Stakeholder` or `Tenant`                                                |
| `TenantId`   | Optional non-empty GUID (BFF only; the page does not filter by tenant)   |
| `CurrencyId` | Optional non-empty GUID — a backend currency id, never an ISO code       |
| `Interval`   | `Day`, `Week`, `Month` or `Year`; timeline only                          |

The BFF rejects anything else that fails these rules with 400 and drops
unknown parameters.

## Figures

- Counts are backend values. Active, past-due and cancel-at-period-end
  subscriptions are at the end of the last day; new, churned and renewal
  counts cover the period. Churn excludes a subscription replaced on the same
  billing account.
- `renewalSuccessRate` and plan `percentage` are shown as reported. Without
  completed renewals the backend returns 0, which the page shows as "not
  available", never 0%.
- `revenues[]` holds MRR and ARR per currency in decimal **minor** units
  (yearly prices ÷ 12, unrounded). Administrative allocations are excluded by
  the backend. The page rounds to a whole minor unit for display only and
  never converts, sums or combines currencies:
  - a selected currency shows its own MRR/ARR and MRR history;
  - with no selection and one reported currency, that currency is shown;
  - with several, the MRR/ARR tiles ask for a currency and each currency's
    figures are listed separately; the MRR chart is unavailable;
  - a currency with no revenue reads "no recurring revenue", never zero.
- Timeline buckets and the interval are used as returned.
- The statuses report is integrated but not rendered: the approved design
  has no status chart.

## Filters and drill-down

URL state: `range` (`7d`, `30d`, `90d`, or `custom` with `from`/`to`),
`interval`, `plan`, `owner` and `currencyId`. Values that do not parse are
dropped and never sent; changes use `router.replace`. Plan options come from
the admin plan directory; currency options from plan currencies plus any
currency the summary reports.

`/subscriptions` filters by status, plan, owner type and renewal only. Plan
segments link to that plan's current Active subscriptions with the owner
filter, and "View subscriptions" carries plan and owner. Dates, currency,
past-due, cancel-at-period-end and renewal outcomes have no destination
filter, so no link pretends to apply them.
