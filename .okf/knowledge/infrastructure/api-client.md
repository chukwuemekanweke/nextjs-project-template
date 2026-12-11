---
type: infrastructure
title: Handwritten API Client
description:
  Contract grouping, operation structure, transport behavior, errors, and client
  extension rules
resource: okf://knowledge/infrastructure/api-client
tags: [constraint, infrastructure, api-client, http]
governance: constraint
code_refs: [packages/api-client/**, backendprojecttemplatewebapi.json]
sources:
  - kind: file
    path: packages/api-client/src/api-client.ts
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

The shared API client is handwritten and independent of React. Do not introduce
Orval, NSwag TypeScript generation, generated DTO/operation directories,
regeneration commands, or generated contract-coverage tests.
`backendprojecttemplatewebapi.json` and the running API at
`http://localhost:8080/` are contract references; `sync:openapi` only refreshes
the checked-in document.

## Adding an operation

1. Put wire types and stable operation metadata in the relevant domain's
   `contracts.ts`.
2. Add the transport-based operation in `operations.ts` and expose it through
   that domain client and public index.
3. Add HTTP-boundary tests for paths, methods, path/query/body handling,
   headers, and response/error behavior.
4. Update related `api-react` integration separately when reusable React Query
   behavior is needed.

The transport owns absolute base URL validation, encoded path interpolation,
repeated query values, JSON and native `FormData` bodies, correlation IDs,
optional bearer tokens, cancellation/timeouts, response parsing, and normalized
`ApiError` values (read from the backend's RFC 9457 problems, including
`code`, `correlationId`, `flowId` and `traceId`; see the `api-error-contract`
concept), and the optional `X-Flow-Id` header from the `flowId` operation
option. Tenant headers are supplied by app client factories. Keep
contracts grouped by stable domain; only genuinely cross-domain types belong
under `shared`.

Features must not construct backend URLs, duplicate transport, or import package
internals. Use declared package/domain exports. Server and browser factories are
separate boundaries.

Responses are typed, not validated, by default. When a body drives an
authorization decision, validate it in the operation without a new
dependency (see `authentication/current-permissions.ts`): check required
fields and types, keep additional properties, and throw a `502
invalid_response` `ApiError` instead of coercing missing data to empty.

Operations that require an idempotency key take it as an explicit argument and
set the header themselves (for example `purchaseSubscription` and
`Idempotency-Key`); callers own the key lifecycle. Body-keyed operations (admin
allocation's `idempotencyKey`) work the same way. When a successful status
carries meaning (allocation `201` created vs `200` replay), read it through the
`onResponse` operation option (`ApiResponseMetadata`); it is called only for
successful responses, never for errors.

Google authentication operations are also handwritten: start the opaque flow,
authenticate an ID credential with a flow token, link an existing password
account, and finish profile-only registration. Preserve backend `outcome` and
stable error-code fields at the wire boundary; applications own cookie and UI
continuation behavior.

Passkey operations keep the WebAuthn Level 3 JSON wire shapes (base64url
strings) in `authentication/contracts.ts`. Browser-only conversion between that
JSON and native `navigator.credentials` objects, serialization, support
detection, and `DOMException` classification live in `browser/webauthn.ts` and
are exported from `@template/api-client/browser`. They are protocol plumbing
only: no cryptography or verification. Do not scatter base64url handling into
applications. `api-react` exposes passkey list/registration/rename/remove
hooks; sign-in options and completion are BFF-only and have no hooks.
