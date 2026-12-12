---
type: domain
title: Admin Registration Analytics
description:
  Live registration metrics, interval trend, and registered-user drilldown
  in the admin portal
resource: okf://knowledge/domains/admin-registration-analytics
tags: [context, admin, analytics, registrations, react-query]
governance: context
code_refs:
  [
    apps/admin-portal/src/app/analytics/registrations/**,
    apps/admin-portal/src/app/api/v1/admin/analytics/registrations/**,
    apps/admin-portal/src/app/api/v1/admin/users/registrations/**,
    apps/admin-portal/src/features/admin-registration-analytics/**,
    packages/api-client/src/admin-registration-analytics/**,
    packages/api-react/src/admin-registration-analytics/**,
  ]
sources:
  - kind: file
    path: docs/architecture/admin-registration-analytics.md
generated: { at: "2026-12-01T00:00:00Z", by: codex }
status: stable
---

## Contract and ownership

The admin app owns `/analytics/registrations`, URL state, DTO mapping, and two
narrow same-origin BFF routes. `@template/api-client` owns the handwritten
analytics and registered-user operations; `@template/api-react` owns their
independent query keys/options/hooks. Both backend reads require
`user-analytics.read`.

Send inclusive DateOnly `From`/`To` values and explicit `Day`, `Week`, `Month`,
or `Year` intervals. Use backend timeline bounds for chart selection. A
selection changes only the user list query, not the full-range analytics
query. The list pages with opaque `cursor`/`limit` (limit 20) and nullable
`nextCursor`; any range, interval or selection change resets the cursor and
its history. The browser must not aggregate pages into global figures.

Only all-time, reporting-period, previous-period, and percentage-change values
are reported. Today/week/month cards and name/email search remain unavailable.
User detail links remain absent from the analytics table; the response's
`appUserId` is compatible with the live `/users/[userId]` route.
