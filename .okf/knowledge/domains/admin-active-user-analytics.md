---
type: domain
title: Admin Active-User Analytics
description:
  Live DAU, WAU, MAU, stickiness, timeline, and selected-day user list in the
  admin portal
resource: okf://knowledge/domains/admin-active-user-analytics
tags: [context, admin, analytics, active-users, react-query]
governance: context
code_refs:
  [
    apps/admin-portal/src/app/analytics/active-users/**,
    apps/admin-portal/src/app/api/v1/admin/analytics/active-users/**,
    apps/admin-portal/src/app/api/v1/admin/users/active/**,
    apps/admin-portal/src/features/admin-active-user-analytics/**,
    packages/api-client/src/admin-active-user-analytics/**,
    packages/api-react/src/admin-active-user-analytics/**,
  ]
sources:
  - kind: file
    path: docs/architecture/admin-active-user-analytics.md
generated: { at: "2026-12-01T00:00:00Z", by: codex }
status: stable
---

## Contract and ownership

The admin app owns `/analytics/active-users`, validated URL state, DTO mapping,
and the two narrow same-origin BFF routes. `@template/api-client` owns the two
handwritten GET operations; `@template/api-react` owns their independent query
keys, options, hooks, and cancellation. Both backend reads require
`users.analytics.read`.

Analytics accepts inclusive DateOnly `From`/`To` only; never send an interval.
The list accepts one required DateOnly `Date` plus opaque `cursor`/`limit`
pagination. Default the selected day to the latest day in the reporting range,
reset cursor history when the range/day changes, and use `appUserId` for
`/users/[userId]` links.

Backend DAU, WAU, MAU, and DAU/MAU percentage are anchored to the range end and
must not be recomputed from chart buckets or list pages. Previous-day comparison
is unavailable. Keep aggregate and list states independent: soft-deleted users
can remain in historical counts, and current-day aggregation is asynchronous.
