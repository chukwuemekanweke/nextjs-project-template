# Admin user management integration

[Architecture index](README.md) · [Documentation index](../README.md)

CAF-FE-008 publishes `/users` and `/users/[userId]` in the Admin Portal. The
browser uses narrow same-origin `/api/v1/admin/users/**` route handlers. Those
handlers read the existing HttpOnly admin session cookies and call the
handwritten `@template/api-client/admin-users` domain; browser JavaScript never
receives access, refresh, or step-up authorization tokens.

## Supported backend contract

- `GET /api/v1/admin/users` supports `Search`, `Role`, `IsLocked`, `TenantId`,
  `Cursor`, and `Limit`, returning `items` and nullable `nextCursor`. The
  production screen currently exposes search, administrative lock status, and
  opaque cursor navigation. KYC, plan, and sort
  controls are disabled because the endpoint does not support them. Role is
  disabled because no authoritative assignable-role catalogue is published.
- `GET /api/v1/admin/users/{userId}` supplies account/profile data, assigned
  roles, latest successful login, active-session count, KYC summary, and
  subscription summary.
- `GET /api/v1/admin/users/{userId}/roles` refreshes assigned backend role
  names. Role definitions and permissions remain backend-owned.
- Lock, unlock, role assignment/removal, individual-session revocation, and
  all-session revocation require a non-empty audit reason and authenticator
  step-up MFA.

For a mutation, its BFF handler verifies the authenticator code against the
exact method, encoded path, query, and `{ reason }` body, then attaches the
single-use `X-Step-Up-Authorization` proof to that one backend call. Proofs and
codes are never logged, cached, returned to browser code, or retried.

## Explicitly unavailable data

The backend does not publish session rows, security activity, authentication
methods/MFA state, an assignable-role catalogue, plan display metadata, or a
last-active timestamp. The UI renders those regions as unavailable rather than
empty, false, or fabricated. Individual-session revocation is implemented at
the contract/BFF boundary but cannot be offered until a session-list read
provides stable session IDs.

Authorization uses backend `users.read` and `users.manage` policies. Admin
admission remains only the portal boundary; a backend `403` renders the
existing forbidden state.
