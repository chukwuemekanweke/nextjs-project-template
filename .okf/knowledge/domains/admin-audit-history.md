---
type: domain
title: Admin Audit History
description:
  Live administrative audit journal and asynchronous export request/redemption
  workflow in the admin portal
resource: okf://knowledge/domains/admin-audit-history
tags: [context, admin, audit, react-query, bff]
governance: context
code_refs:
  [
    apps/admin-portal/src/app/audit/**,
    apps/admin-portal/src/app/api/v1/admin/audit-logs/**,
    apps/admin-portal/src/features/admin-audit/**,
    apps/admin-portal/src/features/admin-exports/**,
    apps/admin-portal/src/app/exports/**,
    apps/admin-portal/src/app/api/v1/exports/**,
    packages/api-client/src/admin-audit-logs/**,
    packages/api-client/src/exports/**,
    packages/api-client/src/server/export-routes.ts,
    packages/dashboard-ui/src/export-download.tsx,
    packages/api-react/src/admin-audit-logs/**,
    packages/api-react/src/exports/**,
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
- Search drafts are trimmed before URL/query comparison. Debounced search and
  immediate filter changes reset the cursor; URL back/forward restores the
  applied search without remounting the export workflow.
- UTC calendar days: `FromUtc` = first day 00:00Z (inclusive), `ToUtc` = day
  after the last day 00:00Z (exclusive).
- `TenantId` is the affected tenant and only narrows results. Keep
  `actorTenantId`/`targetTenantId` and `actor.userId`/`actor.stakeholderId`
  apart; a `null` target tenant means a global target.
- Map action identifiers to labels for display only; show unknown identifiers
  verbatim and send identifiers unchanged. Add new backend actions to the
  catalog (retired ones go to `adminAuditRetiredActions`).
- Render `changes` as typed JSON text, never HTML.
- Export requires `audit.export` independently of `audit.read`. The dialog
  captures the applied filters once, excludes cursor/limit, and rechecks
  effective permissions on confirmation. It submits to
  `POST /api/v1/admin/audit-logs/export` with a UUID `Idempotency-Key`.
  Keep the exact body and key together for retries, and prevent concurrent
  submissions. Acceptance links to `/exports/{exportId}`; email remains the
  primary delivery channel.
- Poll `GET /api/v1/exports/{exportId}` only while pending/processing. Redeem
  completed files through the authenticated BFF download route: it follows the
  backend's authorization and identity checks. The status page uses the
  session-refresh transport to request the short-lived destination and then
  navigates to it. The BFF also supports direct redirect delivery. Neither path
  buffers the file or exposes backend bearer tokens.
- Completed exports become unavailable when `expiresAtUtc` is reached and
  revalidate once. Download 403/404/410 answers suppress the action; 409
  revalidates status, while 429 and transient failures stay retryable. Forward
  backend `Retry-After` through the download BFF.

- Both portals share `useExportRedemption` and `ExportDownload`. Before a direct
  download the BFF checks status for an allowed type. Admin audit requires
  `audit.export`, financial PDFs require `financial-documents.read`. The backend
  checks PDF access context. Never infer document ids or follow redirects server-side.
- Use the shell's latest permission snapshot even after a failed refresh. Block
  confirmed denials and unsupported types. Loading or unavailable permissions
  leave status and download to independent backend authorization. Only authorized
  Failed reports show a validated short failure code alongside recovery text.
- Both portals accept InvoicePdf and ReceiptPdf. Status omits the original
  access context. The backend stores and enforces it, verifies requester
  ownership and sends the portal-specific email link. Strict PDF portal
  separation needs a backend contract change. User routes exclude AdministrativeAudit.
