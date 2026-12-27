# Admin active-user analytics

[Architecture index](README.md) · [Documentation index](../README.md)

CAF-FE-011 publishes the read-only admin report at
`/analytics/active-users`. The frontend contract was verified against backend
revision `50834bb68381359faeabb1d2fc5f4b34d474491f`.

The browser uses two same-origin authenticated reads:

- `GET /api/v1/admin/analytics/active-users?From=2026-11-01&To=2026-11-30`
- `GET /api/v1/admin/users/active?Date=2026-11-30&Limit=20`

Both require `users.analytics.read`. `From`, `To`, and `Date` are inclusive UTC
calendar dates. The analytics endpoint does not accept an interval. DAU, rolling
seven-day WAU, rolling thirty-day MAU, and DAU/MAU percentage are authoritative
backend aggregates anchored to `To`; the frontend never derives them from the
timeline or list pages. The API does not report a previous-day comparison, so
the screen marks it unavailable.

The selected day is independent from the reporting-range query and defaults to
the latest day in that range. Changing the range or selected day resets opaque
cursor history. The list uses `appUserId` for the existing `/users/[userId]` route;
`stakeholderId` is not substituted. Analytics and list failures render
independently because historical aggregates may include soft-deleted users that
the list cannot show. Current-day activity is eventually consistent.
