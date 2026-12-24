---
type: domain
title: Providers Domain
description: Admin payment-provider directory and step-up activation workflow boundaries
resource: okf://knowledge/domains/providers
tags: [context, domain, providers, api]
governance: context
code_refs:
  [
    apps/admin-portal/src/features/admin-providers/**,
    apps/admin-portal/src/app/api/v1/payment-providers/**,
    packages/api-client/src/admin-payments/**,
    packages/api-react/src/admin-payments/**,
    packages/api-client/src/providers/**,
    packages/api-react/src/providers/**,
  ]
sources:
  - kind: file
    path: packages/api-client/src/providers/operations.ts
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

The providers domain currently exposes the backend operation for selecting an
active provider, with its request/response contract and metadata grouped under
`packages/api-client/src/providers`. `packages/api-react/src/providers` exposes
the reusable mutation adapter.

The Admin Portal lists payment providers through
`GET /api/v1/payment-providers` and activates/deactivates one through
`PUT /api/v1/payment-providers/{id}/activation`. Activation verifies step-up
for the exact method, path and `{ isActive, reason? }` body; the proof remains
server-side. The list requires `payments.read`; changing activation requires
`payments.manage` and a current effective-permissions check. A 403 on the
read hides cached rows and actions. The browser refresh transport never
replays writes carrying the step-up header. The directory and dashboard show
`isActive` as Active or Inactive, an administrative setting independent of
operational health. A failed background list refresh keeps cached rows with a
stale warning and disabled activation controls; a successful mutation remains
successful even if its follow-up refresh fails. Confirmation rechecks current
permissions and provider state, and is dismissed when either changes. Search
is bounded local filtering because the directory response is not paginated.

Configure, connection-test and non-payment-provider directory actions remain
disabled because the backend exposes no contract for them. Keep transport in
`api-client`, reusable query/mutation mechanics in `api-react`, and messages,
step-up dialog and product workflow in the owning application.
