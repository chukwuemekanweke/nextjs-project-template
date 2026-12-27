---
type: infrastructure
title: Authentication and Session Infrastructure
description:
  Cookie sessions, BFF endpoints, protected routes, refresh coordination,
  expiration, and admin admission
resource: okf://knowledge/infrastructure/authentication-sessions
tags: [constraint, infrastructure, authentication, sessions, concurrency]
governance: constraint
code_refs:
  [
    packages/api-client/src/authentication/session-route.ts,
    packages/api-client/src/browser/**,
    apps/user-portal/src/lib/logout.ts,
    apps/user-portal/src/lib/session-*.ts,
    apps/user-portal/src/lib/two-factor-*.ts,
    apps/user-portal/src/lib/passkey-*.ts,
    apps/user-portal/src/app/api/auth/passkey/**,
    apps/user-portal/src/proxy.ts,
    apps/user-portal/src/lib/public-paths.ts,
    apps/user-portal/src/lib/user-layout.ts,
    apps/user-portal/src/app/api/auth/session/**,
    apps/admin-portal/src/lib/session-*.ts,
    apps/admin-portal/src/lib/admin-admission.ts,
    apps/admin-portal/src/lib/admin-session-authorization.ts,
    apps/admin-portal/src/lib/logout.ts,
    apps/admin-portal/src/lib/sign-in-feedback.ts,
    apps/admin-portal/src/components/admin-access-state.ts,
    apps/admin-portal/src/components/admin-layout-shell.tsx,
    apps/admin-portal/src/components/logout-button.tsx,
    apps/admin-portal/src/app/sign-in/sign-in-form.tsx,
    apps/admin-portal/src/proxy.ts,
    apps/admin-portal/src/app/api/v1/authentication/me/**,
    apps/admin-portal/src/app/api/auth/session/**,
  ]
sources:
  - kind: file
    path: packages/api-client/src/browser/session-lifecycle-coordination.ts
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

User and Admin sessions use separate secure, HttpOnly, SameSite=Lax, path-rooted
`__Host-` access and refresh cookies. Expiry is shortened by a safety window.
Tokens remain server-side; BFF session routes sign in, refresh, log out,
set/clear cookies, and return only safe session metadata.

User Portal Google authentication starts through a BFF route that stores the
backend's opaque flow token in the short-lived, secure, HttpOnly
`__Host-user-google-auth-flow` cookie and returns only nonce/expiry to the
browser. GIS returns an ID credential that browser memory immediately posts to
the BFF. Authenticated, password-link, and profile-only registration outcomes
all issue the existing access/refresh cookies through `setSessionCookies`;
continuations preserve the flow cookie and successful or terminal flows clear
it. Neither the flow token nor application tokens enter browser state or URLs.

User Portal password and Google sign-in responses are discriminated as
`authenticated` or `two_factor_required`. The BFF stores the latter's opaque
challenge plus expiry only in the secure, short-lived, HttpOnly
`__Host-user-two-factor-challenge` cookie. No access or refresh cookie is set
until `/api/auth/session/two-factor` verifies an authenticator or single-use
recovery code. Browser JavaScript receives only status and expiry. Success,
cancellation, and terminal challenge errors clear the continuation cookie.
Ordinary refresh rotation never invokes MFA after the application session has
been established.

User Portal passkey sign-in starts at `/api/auth/passkey/options`, which keeps
the backend's single-use flow token in the HttpOnly
`__Host-user-passkey-sign-in-flow` cookie and returns only WebAuthn request
options. `/api/auth/session/passkey` forwards the browser assertion with that
token, clears the flow cookie after every attempt (the backend consumes it),
and reuses the two-factor challenge cookie or `setSessionCookies`. The passkey
endpoint names expiry `accessTokenExpiresAtUtc`; `passkeySessionTokens` adapts
it to `SessionTokenResponse` rather than introducing a second session format.

The User Portal proxy admits only the exact public pages in
`src/lib/public-paths.ts` (sign-in, two-factor, register, confirm-email,
forgot-password); add pages there, never by widening the matcher, and also
to the authentication-layout paths in `src/lib/user-layout.ts` so anonymous
pages never render the signed-in dashboard chrome. Password
reset BFF routes are anonymous, `no-store`, and never set or clear cookies.

Protected-route proxies validate access-token time claims and refresh from the
refresh cookie when needed. Refreshes are deduplicated per refresh token.
Unauthenticated results clear cookies and redirect to sign-in with `returnTo`.
Admin sessions also require admission on initial sign-in and every
protected-route/refresh decision: any of the backend's four seeded roles
(`Administrator`, `ComplianceOfficer`, `FinanceOfficer`, `SupportAgent`) in the
access token's role claims, decided only by `lib/admin-admission.ts`
(`evaluateAdminAdmission`/`isAdminPortalAccessToken`; fails closed on a
missing or malformed claim; exact role names). Never re-add a role list or a
role setting elsewhere (`ADMIN_REQUIRED_ROLE` was removed in CAF-FE-020) and
never map roles to permissions in the frontend. Rejected sessions are logged
out best-effort (`logoutRejectedAdminSession`) and never persisted. Admission
is not authorization: the backend authorizes every request from current role
membership, and a 403 inside an admitted session never refreshes, retries or
signs out. Effective permissions come only from `GET
/api/v1/authentication/me/permissions` (no-store BFF, `useCurrentPermissions`,
read once by the shell), never from JWT role claims. The backend issues no
eligibility claim, so `ADMIN_PORTAL_ROLES` mirrors its role catalogue until
one exists; never call `me/permissions` from the proxy.

The shell derives its access from that read in
`components/admin-access-state.ts`: `loading` (only destinations without a
`permission`), `ready`, `stale` (background failure: keep this session's last
snapshot, warn with Retry), `unavailable` (first read failed: show every
item that does not require a known grant, warn with Retry; a failure is never
"no permissions" or "ineligible"),
and `revoked` (`200` with `isAdminPortalEligible: false`: render nothing
privileged and terminate with `reason: "admin_access_revoked"`). An eligible
administrator with no permissions stays admitted. The query cache is cleared
at termination and before the fresh-document navigation after sign-in; never
let one session's cached reads survive into another. Admin sign-in enters the
validated `returnTo` with `window.location.replace`, not App Router navigation,
so a protected-route result prefetched before cookies were set cannot keep an
authenticated administrator on the sign-in page. Browser session refreshes
notify `onSessionRefreshed` (`lib/session-fetch.ts`, never after termination began),
which the shell uses to revalidate permissions. Confirmed grant changes
invalidate only their affected feature queries, including export status after
`audit.export` changes; a failed permission refresh retains the prior snapshot
and is never treated as revocation.

Both portals terminate through their app-owned `logoutPortalSession`
(`lib/logout.ts`), entered through `terminatePortalSession` (sign-out and Admin
eligibility revoked) or the transport's `onSessionExpired` (`403
session_inactive`, failed refresh, replay still unauthenticated). Do not add a
second logout path. It latches synchronously, stops browser refresh/replay,
cancels private queries, awaits an active refresh, calls BFF `DELETE
/api/auth/session`, clears registered private data and redirects with a full
page load. The no-store BFF response separately reports local cleanup and
backend revocation as `confirmed`, `already_inactive`, or `unconfirmed`; a
failure never claims backend revocation was confirmed and sign-in shows
`notice=sign_out_unconfirmed`. While terminating, portal shells render no
private content; Admin also disables its permissions observer.

Portal-scoped Web Locks serialize browser refresh, authentication completion
and logout. Recheck lifecycle ownership inside the lock and after each await.
The shared record holds a random lifecycle id, generation, termination flag
and safe logout result. BroadcastChannel and storage events prompt reconciliation
against the current record. Focus, visibility and pageshow recover missed
notifications. Replacement clears previous private data and reloads protected
pages without deleting the new session. Remote termination hides content and
waits up to ten seconds for the result. A missing result leaves cleanup and
revocation unconfirmed. Legacy 204 confirms local cleanup only. Admin feedback
preserves access removal alongside a logout warning. Unsupported browsers retain
same-tab coordination. Late proxy Set-Cookie headers require server-side
ordering guarantees. Backend authorization remains authoritative.

After portal callbacks are ready, protected tabs reconcile existing termination
even if the original event was missed. Public authentication pages can still
start sign-in. A snapshot can synchronously replace the local lifecycle, so
check the epoch before claiming logout ownership. Password, Google and passkey
MFA responses clear the previous session cookies. Record a random attempt under
the authentication lock before releasing it. Queued logout then uses confirmed
local cleanup and unconfirmed revocation, preserving the HttpOnly challenge.
Only completed authentication starts a new lifecycle. Google cancellation
resets the mounted flow for a fresh nonce and ignores disposed callbacks.

Browser `sessionFetch` refreshes only eligible same-origin, non-auth requests
after a 401 whose response represents session authentication failure: code
`authentication_required` or `invalid_access_token`, or no code at all
(`isSessionAuthenticationFailure`). Both portals also expire the session
once, without refreshing (the refresh token belongs to the revoked session),
on an explicit `403 session_inactive` (`isSessionRevocation` via
`shouldExpireResponse`), whether on the first answer or the one replay; one
`classify` step handles both. Any other 403 is a permission answer. Expected domain-level 401 responses,
including `invalid_two_factor_code` and `mfa_verification_failed`, must bypass
refresh and expiration so the initiating workflow remains retryable. The
transport clones retryable Request objects, coordinates one active refresh,
records a session version so concurrent requests reuse a completed refresh,
retries once, then performs terminal expiration/logout and redirect once.
Admin mutations carrying the step-up header and writes under the admin API
prefix can refresh the session but are never replayed. A new attempt requires
explicit confirmation and a fresh authenticator code.
Termination takes precedence: once `terminating` is set no refresh starts, no
request is replayed (rechecked after every await), and a refresh completing
later neither bumps the version nor notifies. Preserve response
classification, active-operation promises, version checks, request cloning,
one-retry limits, the termination flag and expiration guards; they prevent
refresh races, false sign-outs, and loops.
