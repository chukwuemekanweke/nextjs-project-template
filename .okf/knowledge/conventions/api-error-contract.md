---
type: convention
title: API Error Contract
description:
  Handling backend RFC 9457 problems, BFF problem responses, support ids,
  flow ids and session-expiry codes across the portals
resource: okf://knowledge/conventions/api-error-contract
tags: [constraint, convention, api, errors, problem-details, bff]
governance: constraint
code_refs:
  [
    packages/api-client/src/client/problem.ts,
    packages/api-client/src/client/flow-id.ts,
    packages/api-client/src/transport/normalize-api-error.ts,
    packages/api-client/src/browser/session-expiry.ts,
    apps/*/src/lib/api-route-error.ts,
    apps/admin-portal/src/components/admin-patterns/forbidden-details.ts,
  ]
sources:
  - kind: url
    path: https://github.com/chukwuemekanweke/dotnet-core-project-template/blob/feat/standardized-api-errors/docs/architecture/api-error-contract.md
generated: { at: "2026-12-05T00:00:00Z", by: human }
status: stable
---

Every backend error (except webhooks) is `application/problem+json` with
`status`, `title`, a stable snake_case `code`, `correlationId` (the backend
request id, also on audit rows), `flowId` (also the `X-Flow-Id` header), an
optional 32-hex `traceId`, and `errors` on 400 `validation_failed`.

- `ApiError` carries `code`, `correlationId`, `flowId`, `traceId`,
  `validationErrors`, `status`/`kind`. **Branch on `code`, keep a status
  (`kind`) fallback** for unknown codes (codes are additive). Never branch on
  or parse `title`, `detail` or validation messages; show fixed copy or
  `safeMessage`.
- BFF routes return problems only through `apps/*/src/lib/api-route-error.ts`:
  `apiRouteError` (backend failures; ids copied only when safe, missing code
  filled from the generic catalog, non-`ApiError` → 500 `internal_error`,
  no response → 503 `service_unavailable`), `invalidRequestProblem` (BFF
  validation → 400 `validation_failed`), `bffProblem` (explicit code) and
  `notFoundProblem`. Never hand-build `{ status, title }` bodies or empty 404s.
- Session expiry: browser `sessionFetch` refreshes only on a 401 with
  `authentication_required`, `invalid_access_token` or no code
  (`isSessionAuthenticationFailure`). Any other coded 401 (`mfa_*`,
  `invalid_two_factor_code`) is a domain answer and is never refreshed or
  replayed. `403 session_inactive` (revoked/ended session) ends the Admin
  session once without refresh (`isSessionRevocation`); `403 forbidden` and
  uncoded 403s never do.
- Responses that break their contract are not coerced: a validated operation
  (`getCurrentPermissions`) throws a `502 invalid_response` `ApiError`.
- Support ids: show `correlationId` as "Request ID" and `traceId` as "Trace
  ID" in support-facing error UI (admin `readErrorMessage`,
  `forbiddenRequestDetails`); never the full `traceparent`.
- Flow ids: pass `flowId` (≤128 of `A-Za-z0-9._:-`) as an operation option to
  send `X-Flow-Id`; BFF server clients forward a valid incoming `X-Flow-Id`.
