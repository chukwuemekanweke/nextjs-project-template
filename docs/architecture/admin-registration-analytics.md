# Admin registration analytics integration

[Architecture index](README.md) · [Documentation index](../README.md)

`/analytics/registrations` is a live admin route backed by two read-only
operations protected by the backend `user-analytics.read` policy:

- `GET /api/v1/admin/analytics/registrations` supplies the all-time count,
  selected-period count, previous-period count, percentage change, reporting
  bounds/timezone, and interval buckets.
- `GET /api/v1/admin/users/registrations` supplies the paged users registered
  within the full reporting range or a selected chart bucket.

The browser calls narrow same-origin BFF handlers. Those handlers use the
server API client and existing session-cookie refresh coordination; tokens and
private API configuration do not enter browser JavaScript.

Ranges are inclusive `YYYY-MM-DD` values. The current backend reports `UTC`,
and the UI labels dates accordingly. Frontend granularities map explicitly to
backend `Day`, `Week`, `Month`, and `Year` intervals. Backend bucket bounds,
not display labels, drive chart-to-table selection. Selecting a bucket changes
only the registered-user query and resets its page.

The backend reports all-time and selected/previous-period totals. It does not
report independent today, current-week, or current-month KPIs, so those cards
remain unavailable rather than being derived from the current page or trend.
It also has no name/email search parameter, so search is disabled. Pagination
uses the reported page, page size, total count, and total pages.

The registration response contains the application-user ID expected by the
future `/users/[userId]` route. CAF-FE-010 does not publish that route, so the
Details action remains unavailable on this independent branch; it can be
activated after CAF-FE-008 is integrated. Null `lastLoginAtUtc` is rendered as
`Never`, matching the backend contract.
