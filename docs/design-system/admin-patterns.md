# Admin patterns

[Design system index](README.md) · [Documentation index](../README.md)

Admin-only feature patterns added by Trello FE-UI-012 (design `ad9386e`,
`4-admin-portal/AdminDashboard*`, `AdminForbidden*`, `AdminStepUp*`). FE-UI-013,
FE-UI-014 and FE-UI-015 build their screens from these instead of new
abstractions. Generic primitives stay in `@template/ui-core` and
`@template/dashboard-ui`; these files only compose them.

```ts
import {
  AdminChartSection,
  AdminDetailHeader,
  AdminFilterBar,
  AdminForbidden,
  AdminKpiCard,
  AdminKpiGrid,
  AdminListCard,
  AdminRangeFilter,
  AdminStepUpDialog,
  AdminSummaryCard,
  AdminSummaryGrid,
  countMetric,
  forbiddenDetailsFromError,
  moneyMetric,
} from "@/components/admin-patterns";
```

All live in `apps/admin-portal/src/components/admin-patterns/`.

## Rules

- Every panel takes a typed state: `ready`, `loading`, `unavailable` (no
  source: a reason, never zero or a sample value), `error` (safe message),
  and `empty` where a list or chart can legitimately be empty.
- Only real, wired reads produce `ready`. Reference figures, providers,
  permission names and dates belong in `*.fixtures.ts` files imported by tests
  only (see `app/_dashboard/admin-dashboard-preview.fixtures.ts` and its import
  guard test).
- Links and actions render only for implemented routes and real backend
  operations. Add the navigation item in `src/config/navigation.ts` with its
  route (the navigation test requires a `page.tsx`).
- The patterns never call APIs, verify codes or decide access. Pages own data
  loading, URL state and mutations.

## Contracts

| File                      | Exports                                                                                                                                                                                                                      | Notes                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `admin-metric.ts`         | `AdminMetric`, `AdminMetricDelta`, `countMetric`, `moneyMetric`                                                                                                                                                              | `countMetric(null)` and `moneyMetric(amount, null)` are `unavailable`; a real `0` is `ready`.                                                                                                                                                                                                                                                                      |
| `kpi-card.tsx`            | `AdminKpiCard({ label, metric, icon?, unavailableLabel? })`, `AdminKpiGrid`                                                                                                                                                  | Reference `.stat`; 1 → 2 → 4 columns.                                                                                                                                                                                                                                                                                                                              |
| `chart-section.tsx`       | `AdminChartSection({ title, kind: "line" \| "bars", data, formatValue?, actions?, onRetry?, selection? })`, `AdminChartData`, `AdminChartSelection`                                                                          | Wraps `ChartFrame`; ready data needs `categories`, `series` (`values` with `null` gaps) and a text `summary`; adds a visually hidden data table. `selection` adds controlled drill-down: one `aria-pressed` button per category (keyboard operable), a highlighted band and a status line; it reports `onSelect(category \| null)` only. No chart library (TD-10). |
| `summary-card.tsx`        | `AdminSummaryCard({ title, data, action?, onRetry? })`, `AdminSummaryGrid`, `AdminSummaryRow`                                                                                                                                | Label/value rows, optional badge display; `action` shows only with ready data.                                                                                                                                                                                                                                                                                     |
| `filter-bar.tsx`          | `AdminFilterBar({ label, children })`, `AdminRangeFilter({ value, onChange?, onSelectCustom?, range?, disabled?, disabledReason? })`, `AdminSearchFilter({ value, placeholder, onChange?, label?, disabledReason? })`        | Controlled. No `onChange` (or `disabled`) renders an inert control with its reason linked by `aria-describedby`. `onSelectCustom` adds "Custom range (UTC)"; the page owns the dates.                                                                                                                                                                              |
| `utc-range.ts`            | `AdminRangePreset`, `AdminReportingRange`, `parseAdminRangePreset`, `resolveUtcRange`, `formatUtcRange`, `isValidUtcDateRange`                                                                                               | Whole inclusive UTC days; labels end in "(UTC)". Parse query params with `parseAdminRangePreset`; accept a custom range only when `isValidUtcDateRange`.                                                                                                                                                                                                           |
| `list-detail.tsx`         | `AdminListCard({ title, toolbar?, actions?, footer?, children })`, `AdminDetailHeader({ title, back?, badges?, meta?, leading?, actions? })`                                                                                 | Put `DataTable variant="embedded"` in the list card and `Pager` in its footer; statuses use `Badge` with an app-local status → tone map.                                                                                                                                                                                                                           |
| `admin-read-state.ts`     | `AdminListState`, `AdminListPage`, `AdminDetailState`, `AdminSection`, `AdminOption(s)State`, `AdminActionAvailability`, `readyAdminOptions`, `isAdminOptionAvailable`, `adminOptionsUnavailableText`, `isPageBeyondResults` | Typed read states for every admin list, detail, section and option source. `unavailable` carries its reason.                                                                                                                                                                                                                                                       |
| `admin-states.tsx`        | `AdminListTable`, `AdminListPager`, `AdminSectionBody`, `AdminDetailFallback`                                                                                                                                                | List body (embedded `DataTable`) and `AdminListCard` footer (`Pager` or range text). A page past the results offers "Back to first page".                                                                                                                                                                                                                          |
| `admin-dates.ts`          | `parseAdminTimestamp`, `formatAdminDateTime`, `formatAdminDate`                                                                                                                                                              | UTC with a "UTC" label. Timestamps must be zone-qualified (`Z`/offset); calendar dates (`2026-12-14`) are shown as written.                                                                                                                                                                                                                                        |
| `admin-values.tsx`        | `AdminNotAvailable`, `AdminDateTime`, `AdminUnavailableHint`, `ADMIN_ACTION_UNAVAILABLE`, `ADMIN_FILTERS_UNAVAILABLE`                                                                                                        | One missing-value presentation (dash + "Not available" for assistive technology) and one disabled-action hint.                                                                                                                                                                                                                                                     |
| `admin-status.ts`         | `AdminBadge`, `lookupAdminBadge`, `UNKNOWN_ADMIN_BADGE`                                                                                                                                                                      | Features own their status → badge maps; the lookup accepts only own keys, so `constructor`/`__proto__`/empty values get a neutral "Unknown".                                                                                                                                                                                                                       |
| `admin-action-failure.ts` | `describeAdminActionFailure`, `AdminActionFailureCategory`                                                                                                                                                                   | Safe copy for a rejected privileged action from `ApiError.kind` (authentication, permission, conflict, invalid, temporary, unexpected). Never shows raw errors.                                                                                                                                                                                                    |
| `forbidden.tsx`           | `AdminForbidden({ resourceLabel?, permission?, requestDetails?, backHref?, title? })`                                                                                                                                        | In-shell 403. Permission text only when the backend names it.                                                                                                                                                                                                                                                                                                      |
| `forbidden-details.ts`    | `forbiddenDetailsFromError(error, { path, occurredAt })`, `formatForbiddenDetails`                                                                                                                                           | Allow-list: status, path without query/fragment, correlation id, UTC time.                                                                                                                                                                                                                                                                                         |
| `step-up-dialog.tsx`      | `AdminStepUpDialog({ open, description, action, confirmLabel, onSubmit, onCancel, pending?, error?, reason?, codeLength?, validityHint? })`                                                                                  | Collects a code (and reason when the contract has one); caller verifies.                                                                                                                                                                                                                                                                                           |
| `step-up-form.ts`         | `StepUpSubmission`, `StepUpReasonConfig`, `decideStepUpSubmit`, `validateStepUp`                                                                                                                                             | Pure rules, unit tested.                                                                                                                                                                                                                                                                                                                                           |

## Usage

List screen (FE-UI-013 users, FE-UI-014/015 operations):

```tsx
<DashboardHeader title="Users" description="…" />
<AdminListCard
  title="All users"
  toolbar={
    <AdminFilterBar label="User filters">
      <SearchInput aria-label="Search users" value={query} onChange={…} />
    </AdminFilterBar>
  }
  footer={<AdminListPager label="Users pages" state={state} onPageChange={setPage} />}
>
  <AdminListTable caption="Users" state={state} columns={columns} keyField={(row) => row.id} emptyTitle="No users found" loadingLabel="Loading users" onPageChange={setPage} />
</AdminListCard>
```

Detail screen with a step-up action:

```tsx
const [stepUp, setStepUp] = useState(false);
const lock = useLockUser(); // the ticket's real mutation, once the API exists

<AdminDetailHeader
  back={{ href: "/users", label: "All users" }}
  title={user.displayName}
  badges={<Badge tone={statusTone[user.status]}>{statusLabel[user.status]}</Badge>}
  actions={<Button variant="dangerOutline" onClick={() => setStepUp(true)}>Lock account</Button>}
/>
<AdminStepUpDialog
  open={stepUp}
  description="Locking an account needs a fresh authenticator check."
  action={{ title: `Lock ${user.displayName}`, description: "Signs the user out everywhere and blocks sign-in until unlocked." }}
  confirmLabel="Lock account"
  reason={{ label: "Reason (recorded in audit history)", required: true }} // only if the API takes one
  pending={lock.isPending}
  error={lock.error ? safeStepUpMessage(lock.error) : null}
  onCancel={() => setStepUp(false)}
  onSubmit={(input) => lock.mutate({ userId, ...input }, { onSuccess: () => setStepUp(false) })}
/>
```

Forbidden state when a backend read returns 403 inside an admitted session:

```tsx
const details = forbiddenDetailsFromError(error, {
  path: pathname,
  occurredAt: new Date().toISOString(),
});
if (details)
  return <AdminForbidden resourceLabel="Users" requestDetails={details} />;
```

Privileged actions: capture the target record's identity (and any role or
session id) in the confirmation state when the dialog opens, build the final
intent from that captured target, and dismiss the confirmation if the
displayed record changes or the action is no longer allowed. Show failures
with `describeAdminActionFailure`; never report success the backend did not
confirm. Use `AdminStepUpDialog` only where the preview assumes step-up
(DR-072) and `ConfirmDialog` otherwise; the final policy is the backend's.

## Extension points and limits

FE-UI-015 adds `features/admin-analytics-shared/`, an application-local
composition layer over `AdminKpiCard`, `AdminChartSection`, `AdminFilterBar`
and `AdminRangeFilter`: `AnalyticsScreenLayout` (header, filter card, KPI row,
charts; a single chart spans the full width), `AnalyticsScreenStateBoundary`
(screen-level loading/error/unavailable and `AdminForbidden` with the
backend's permission and safe request details), `AnalyticsSelect` (controlled
select over `AdminOption`s: only supplied values are shown selected or
reported, optional "all" choice, linked reason when inert),
`AnalyticsReportingPeriodFields` (preset plus custom UTC dates) and
`ReportedCurrencyNotice`. It owns no calculations or domain models. Financial
charts format values in the model's `reportedCurrencyCode`, never in a newly
selected currency filter; while they differ the notice says the shown figures
are still in the reported currency. Registration and active-user charts use
`AdminChartSection` `selection` for drill-down: the selected period (a
`UtcDateRange`) or date (ISO calendar date) is a controlled filter value, the
table title states the same context, and changing the range clears it.
Operational actions take per-record `AdminActionAvailability` (plus an
optional confirmation for providers); a screen-level handler never makes a
record eligible, and a captured provider confirmation is re-checked against
the current record before the intent is reported. Registration, active-user,
payment and subscription models stay in their feature directories. Providers,
reference data, audit and system health reuse the existing list, section and
status patterns directly. All eight remain test-preview compositions with no
route, navigation item or production fixture import.

- Charts: add a `kind` only when a screen needs it; replace the inline SVG
  with Recharts when TD-10 is decided, keeping `AdminChartData`.
- Range filter: wire `onChange` to URL search params when an analytics API
  accepts a period; keep the disabled state otherwise. Custom ranges use
  native `type="date"` inputs (UTC calendar dates) until a date-picker
  decision is made.
- Forbidden: the proxy redirects sessions without any administrative role to
  `/sign-in` and the sign-in BFF returns 403 there, so the in-shell states
  apply only to backend 403s inside an admitted session (CAF-FE-020). A
  denied page read renders `AdminForbidden`; a denied region of a screen
  (an `AdminSection` in state `forbidden`, or a drill-down list) renders the
  compact `AdminSectionForbidden` while independent regions keep rendering.
  Map failed reads with `adminReadFailure` (only 403 is `forbidden`). `/`
  has no backend reads, so "Back to dashboard" cannot loop.
- Step-up: no step-up endpoint or admin MFA exists (DR-041, DR-072). Do not
  show a validity window, permission names or success until the backend
  contract defines them; `validityHint` exists for that copy.
- Tables: use `DataTable` (through `AdminListTable` for lists). A matrix that
  needs row headers and group headings spanning every column (the FE-UI-013
  permission matrix, `features/admin-roles/permission-matrix.tsx`) stays a
  specialised accessible `<table>` with `scope` headers rather than bending
  `DataTable`.
- Do not move these into `packages/*` unless a second portal needs them.

## Fidelity primitives (FE-UI-021)

See [admin-portal-fidelity-correction.md](./admin-portal-fidelity-correction.md).

| Primitive                                  | Use                                                                                                                                                              |
| ------------------------------------------ | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `AdminListCard hideTitle`                  | Reference list card: the title is an sr-only `h2`; no header bar unless actions or a description exist. Carries `min-w-0` so wide tables scroll inside the card. |
| `AdminListSearch`                          | Toolbar search with a visually hidden label, capped at 320px on wider screens. Inert (disabled) without `onChange`; link the reason with `describedBy`.          |
| `AdminChipSelect`                          | "Status: Any" chip filters; `FilterSelect` (billing) wraps it.                                                                                                   |
| `AdminReference`                           | Mono, nowrap id; values over 14 characters show `first8…last4` with the full value announced and in `title`.                                                     |
| `AdminDateTime short`                      | "25 Nov 10:32" in tables; the full UTC timestamp is announced and in `title`.                                                                                    |
| `AdminTimeline`                            | Reference `.tl` status history: ringed brand dots joined by a connector. `BillingTimeline` renders through it.                                                   |
| `compactMoneyMetric` / `withMetricContext` | KPI amounts as `₦15,000` / `₦6.4M` with `exactValue` announced; add context only to ready metrics.                                                               |
| `AdminDetailHeader`                        | Plain page header; a profile card only when `leading` is set. `monoTitle` for reference ids such as payment references.                                          |
| Table column `hideHeader`                  | Visually hidden header for action columns (the header stays in the accessibility tree).                                                                          |
