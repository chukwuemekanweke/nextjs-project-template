# Admin subscription analytics

CAF-FE-017 publishes the read-only admin report at
`/analytics/subscriptions`. The frontend contract was verified against backend
revision `2b917ff` (`AdminSubscriptionAnalyticsController`, its validators,
the response records and `SubscriptionAnalyticsReadModelRepository`), then
updated for backend `87de7d9` (#107: currency directory, nullable renewal
rates, `tenants.read`) and the standardized problem contract (#108).

## Reads

The browser calls one same-origin BFF route,
`/api/v1/admin/subscriptions/analytics/[report]`, for five reports:
`summary`, `timeline`, `renewals`, `plans` and `statuses`. Each requires
`subscriptions.analytics.read`; the BFF forwards the session's access token
server-side and passes backend problems (status, `code`, `correlationId`,
`flowId`, `traceId`) through unchanged. Its own 400s are
`validation_failed` problems and an unknown report is a `not_found` problem.

Filter options come from two shared lookups: the currency directory
(`/api/v1/reference-data/currencies`, any active session) and the tenant
directory (`/api/v1/admin/tenants`, `tenants.read`, which every analytics role
holds; a 403 disables only the tenant filter).

Query parameters are the backend's names:

| Parameter    | Rule                                                                     |
| ------------ | ------------------------------------------------------------------------ |
| `From`, `To` | Inclusive UTC `DateOnly` days, given together, ordered, at most 366 days |
| `PlanId`     | Optional non-empty GUID                                                  |
| `OwnerType`  | `Stakeholder` or `Tenant`                                                |
| `TenantId`   | Optional non-empty GUID                                                  |
| `CurrencyId` | Optional non-empty GUID — a backend currency id, never an ISO code       |
| `Interval`   | `Day`, `Week`, `Month` or `Year`; timeline only                          |

The BFF rejects anything else that fails these rules with 400 and drops
unknown parameters.

## Figures

- Counts are backend values. Active, past-due and cancel-at-period-end
  subscriptions are at the end of the last day; new, churned and renewal
  counts cover the period. Churn excludes a subscription replaced on the same
  billing account.
- `renewalSuccessRate` and plan `percentage` are shown as reported. The rate
  is `null` when no renewal reached a terminal outcome; the page shows "not
  available" for `null` (checked with `=== null`, never coerced) and a real
  0 as 0%.
- `revenues[]` holds MRR and ARR per currency in decimal **minor** units
  (yearly prices ÷ 12, unrounded). Administrative allocations are excluded by
  the backend. The page rounds to a whole minor unit for display only, scales
  with the currency directory's `minorUnitExponent` (a `null` exponent shows
  the raw minor units with the code rather than a guessed scale; without the
  directory the `Intl` scale is used), and never converts, sums or combines
  currencies:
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
`interval`, `plan`, `owner`, `tenant` and `currencyId`. Values that do not
parse are dropped and never sent; changes use `router.replace`. Plan options
come from the admin plan directory. Tenant options are the first 100 tenants
of the tenant directory; it hides soft-deleted tenants, so their history is
still in the reports and a known id in the URL stays selected as "Selected
tenant". Currency options list every recognized currency (deactivated ones
marked inactive) plus any currency the summary reports that the directory
lacks.

`/subscriptions` filters by status, plan, owner type and renewal only. Plan
segments link to that plan's current Active subscriptions with the owner
filter, and "View subscriptions" carries plan and owner. Dates, tenant,
currency, past-due, cancel-at-period-end and renewal outcomes have no
destination filter, so no link pretends to apply them.

## Errors

Error states branch on the problem `code` (`validation_failed`,
`currency_not_found`) with the HTTP status as fallback, and show the backend
request id (`correlationId`) and, when present, the trace id. 401 is a
session message, 403 the forbidden page with the same ids.
