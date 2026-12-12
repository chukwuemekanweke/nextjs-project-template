---
type: domain
title: Admin Audit History
description:
  Live administrative audit journal in the admin portal; backend filtering,
  UTC bounds, tenant semantics and the export boundary
resource: okf://knowledge/domains/admin-audit-history
tags: [context, admin, audit, react-query, bff]
governance: context
code_refs:
  [
    apps/admin-portal/src/app/audit/**,
    apps/admin-portal/src/app/api/v1/admin/audit-logs/**,
    apps/admin-portal/src/features/admin-audit/**,
    packages/api-client/src/admin-audit-logs/**,
    packages/api-react/src/admin-audit-logs/**,
  ]
sources:
  - kind: file
    path: docs/architecture/admin-audit-history.md
generated: { at: "2026-12-06T00:00:00Z", by: claude }
status: stable
---

## Contract and ownership

`@template/api-client/admin-audit-logs` owns the handwritten
`GET /api/v1/admin/audit-logs` operation (`audit.read`, no step-up), the
backend action and target-type catalogs, and `validateAdminAuditLogsQuery`,
which mirrors the backend validator. The BFF route and the browser model both
use that validator: the BFF forwards only allowlisted, valid parameters with
`Cache-Control: no-store, private`; the page never sends invalid filters.
`@template/api-react/admin-audit-logs` keys every effective filter, cursor and
limit, keeps the previous result as placeholder data, and takes `enabled: false`
while filters are invalid.

## Rules

- Filtering and cursor paging happen on the backend (`cursor`/`limit` and
  `nextCursor`); never filter a loaded page locally or infer a total.
- UTC calendar days: `FromUtc` = first day 00:00Z (inclusive), `ToUtc` = day
  after the last day 00:00Z (exclusive).
- `TenantId` is the affected tenant and only narrows results. Keep
  `actorTenantId`/`targetTenantId` and `actor.userId`/`actor.stakeholderId`
  apart; a `null` target tenant means a global target.
- Map action identifiers to labels for display only; show unknown identifiers
  verbatim and send identifiers unchanged. Add new backend actions to the
  catalog (retired ones go to `adminAuditRetiredActions`).
- Render `changes` as typed JSON text, never HTML.
- Export is not part of this feature: do not call
  `/admin/audit-logs/export`; asynchronous export is FE-EXPORT-01.
