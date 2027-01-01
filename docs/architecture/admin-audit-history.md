# Admin audit history

[Architecture index](README.md) · [Documentation index](../README.md)

CAF-FE-022 publishes the read-only administrative audit journal at `/audit`.
The frontend contract was verified against backend revision `13ccbcd`
(`AdminAuditLogsController.List`, `ListAdministrativeAuditLogsRequest`,
`AdministrativeAuditFilterValidator`, `AdministrativeAuditReadModelRepository`).

The browser makes one same-origin read through an allowlisted BFF route:

- `GET /api/v1/admin/audit-logs?Search=…&Action=…&ActorUserId=…&TargetType=…&TargetId=…&TenantId=…&CorrelationId=…&FromUtc=…&ToUtc=…&Limit=20`

It requires `audit.read` and an active session; there is no step-up. The BFF
reads the access token from the server cookie, forwards only these parameters
after validating them with the backend's rules (search 2–100 characters,
catalog action and target type, non-empty GUIDs, correlation id at most 128,
`ToUtc` later than `FromUtc`, limit 1–100), passes backend status codes
and problem bodies through, and marks every response `no-store, private`.
The journal is platform-wide: `TenantId` matches the affected (target) tenant
and only narrows results; it is never tenant or authorization context.

Every filter is applied by the backend; a loaded page is never filtered
locally. Filters and the opaque cursor live in the URL; a filter change returns
to the first request, search is debounced, and identifier filters (administrator, target, target
tenant, correlation) apply on submit because no lookup endpoints exist. The
period uses whole UTC calendar days, as the shared range filter labels it:
`FromUtc` is the first day at 00:00Z (inclusive) and `ToUtc` is the day after
the last selected day at 00:00Z (exclusive), so the end day is fully included.
Filters that fail validation are reported beside the filter bar and are not
sent. Pages use `cursor`, `limit` and nullable `nextCursor` (limit 20). Cursor
tokens are forwarded unchanged; the UI neither calculates pages nor displays an
invented total. The previous result stays visible while the next loads.

Rows keep backend values: actor display name, action (stable identifier mapped
to a label; an unknown identifier from a newer backend is shown verbatim),
target name or id, and reason. A `null` `targetTenantId` means a deliberately
global target. `actorTenantId` and `targetTenantId`, and `actor.userId` and
`actor.stakeholderId`, are never substituted for each other. The details dialog
uses the list record (there is no details endpoint) and renders `changes` as
typed JSON text, so `"true"` and `true` stay distinct; nothing is rendered as
HTML. A 403 shows the access-denied state, other failures an error with retry;
nothing falls back to sample data, and sign-out clears the query cache.

## Asynchronous audit exports

Audit history uses `audit.read`. Export requests separately require
`audit.export`. Opening the confirmation dialog snapshots the applied filters
without pagination. Retries in the dialog reuse the captured body and its
idempotency key. Acceptance links to the export status page and email remains
the primary delivery channel.

The status page polls while a report is Pending or Processing and stops on
terminal states or failed reads. Download redemption uses the shared browser
session refresh against the BFF and navigates to the validated short-lived
HTTPS destination. Files go directly from private object storage to the browser.

The same `/exports/{exportId}` page handles [invoice and receipt PDFs](./11-subscriptions-and-billing.md#email-pdf). Only audit files use `audit.export` and link back to audit history. Unknown types have no download action.

The shell owns the permissions read. A loading or unavailable first read leaves both status and download authorization to the backend. A current or last successful snapshot blocks redemption if the relevant grant is missing. Lost portal eligibility ends the session. A rejected download takes precedence over a previously successful status.

For an authorized Failed export, the generic recovery message can include a plain-text error reference. The API client accepts up to 64 ASCII letters, digits and underscores starting with a letter. It drops malformed optional references without losing the status.
