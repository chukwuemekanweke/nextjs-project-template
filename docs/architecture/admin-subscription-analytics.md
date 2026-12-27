# Admin subscription analytics

[Architecture index](README.md) · [Documentation index](../README.md)

CAF-FE-017 publishes the read-only admin report at
`/analytics/subscriptions`. The frontend contract was verified against backend
revision `2b917ff` (`AdminSubscriptionAnalyticsController`, its validators,
the response records and `SubscriptionAnalyticsReadModelRepository`), then
updated for backend `87de7d9` (#107: currency directory, nullable renewal
rates, `tenants.read`) and the standardized problem contract (#108). The
status chart and record drill-downs depend on the drill-down endpoints of
the backend branch `feat/caf-fe-017-subscription-analytics-drilldowns`, which must be deployed first.

## Contents

- [Reads](#reads)
- [Figures](#figures)
- [Filters and drill-down](#filters-and-drill-down)
- [Errors](#errors)

## Reads

The browser calls one same-origin BFF route,
`/api/v1/admin/subscriptions/analytics/[report]`, for five reports:
`summary`, `timeline`, `renewals`, `plans` and `statuses`, and two record
drill-downs: `subscriptions` and `renewal-records`. Each report requires
`subscriptions.analytics.read`; a drill-down also requires
`subscriptions.read`, because aggregate access never grants record access; the BFF forwards the session's access token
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

Drill-downs add `Metric` (`Active`, `New`, `Churned`, `PastDue`,
`CancelAtPeriodEnd` or `Status`), `Status` (a backend status, required with
and only with `Metric=Status`), `Outcome` (`Successful` or `Failed`, renewal
records only), an opaque `Cursor` and `Limit` (1–100).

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
- `revenues[]` holds MRR and ARR per currency as actual decimal amounts
  (yearly prices ÷ 12, unrounded). Administrative allocations are excluded by
  the backend. The page rounds for display only, using the currency
  directory's `decimalPlaces` as display precision (a `null` value shows the
  amount with its own digits rather than a guessed precision; without the
  directory `Intl`'s precision is used), never rescales, and never converts,
  sums or combines currencies:
  - a selected currency shows its own MRR/ARR and MRR history;
  - with no selection and one reported currency, that currency is shown;
  - with several, the MRR/ARR tiles ask for a currency and each currency's
    figures are listed separately; the MRR chart is unavailable;
  - a currency with no revenue reads "no recurring revenue", never zero.
- Timeline buckets and the interval are used as returned.
- "Subscription status distribution" renders the statuses report: the latest
  status at the end of the period of every filtered subscription, ended
  ones included, with the backend's counts and percentages, semantic
  colours (Active success, Cancelled danger, Expired warning, Scheduled
  info, Pending neutral; an unknown status keeps its name in a neutral
  colour) and the total in the centre. Cancellation at period end is a
  flag, not a status, so those subscriptions count as Active.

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

Figures open one records dialog (`subscription-analytics-drilldown-dialog.tsx`)
instead of navigating away: the Active, New, Churned, Past due and Cancel at
period end KPIs; an Active-over-time point (subscriptions active at the end
of that bucket); a New or Churned bar or legend entry; a plan segment
(Active, narrowed to the plan); a status segment; and a Successful or Failed
renewal bar or legend entry (renewal events, so a subscription can appear
more than once). MRR, ARR and the renewal rate are informational.

- The backend selects the records with the reports' own predicates, so the
  dialog's total equals the figure for the same filters. Membership is
  historical; each row's status, cancellation and billing dates are current
  values ("Current status").
- A bar or point uses its bucket's days clamped to the reporting period, as
  the timeline counts them; a legend entry uses the whole period.
- The dashboard filters are inherited and listed; the criteria that define
  the figure (snapshot or dates, metric, status, outcome, segment plan) are
  marked and cannot be removed. Nothing is filtered or counted in the browser.
- Reads run only while the dialog is open, are not cached as placeholders,
  and page with the backend cursor (10 rows, newest first). A different
  figure remounts the body, so paging resets and no previous rows show.
- Figures still showing a previous query's data are not selectable.
- Loading, empty (figure-specific), error, 401 and 403 states are separate;
  403 explains that the records also need `subscriptions.read`. Escape and
  the close buttons dismiss the dialog; focus returns to the trigger.
- Each row links to `/subscriptions/{id}`. There is no "view all" link:
  `/subscriptions` filters current status, plan, owner type and renewal only,
  with no date, tenant or currency filter, so it cannot reproduce a figure.
  "View subscriptions" carries plan and owner.

## Errors

Error states branch on the problem `code` (`validation_failed`,
`currency_not_found`) with the HTTP status as fallback, and show the backend
request id (`correlationId`) and, when present, the trace id. 401 is a
session message, 403 the forbidden page with the same ids.
