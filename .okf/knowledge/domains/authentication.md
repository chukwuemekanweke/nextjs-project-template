---
type: domain
title: Authentication Product Workflows
description:
  Customer and administrator authentication workflows, including User Portal
  authenticator MFA
resource: okf://knowledge/domains/authentication
tags: [context, domain, authentication, workflows]
governance: context
code_refs:
  [
    apps/user-portal/src/app/sign-in/**,
    apps/user-portal/src/app/register/**,
    apps/user-portal/src/app/confirm-email/**,
    apps/user-portal/src/app/forgot-password/**,
    apps/user-portal/src/app/security/**,
    apps/user-portal/src/lib/registration.ts,
    apps/user-portal/src/lib/password-reset*.ts,
    apps/admin-portal/src/app/sign-in/**,
    apps/admin-portal/src/app/api/v1/admin/users/**,
    apps/admin-portal/src/lib/admin-user-step-up.ts,
    apps/admin-portal/src/lib/admin-step-up.ts,
    apps/admin-portal/src/lib/two-factor-*.ts,
    apps/admin-portal/src/app/api/auth/session/**,
    apps/admin-portal/src/app/api/v1/authentication/**,
    apps/admin-portal/src/app/security/**,
    apps/admin-portal/src/features/admin-security/**,
    apps/admin-portal/src/lib/session-fetch.ts,
    apps/admin-portal/src/components/admin-patterns/step-up-*.ts*,
    apps/admin-portal/src/components/admin-patterns/admin-action-failure.ts,
    packages/api-client/src/browser/**,
    packages/auth-ui/**,
    apps/user-portal/src/lib/auth-feedback.ts,
    apps/user-portal/src/components/user-auth-layout.tsx,
    apps/admin-portal/src/lib/sign-in-feedback.ts,
    packages/api-client/src/authentication/**,
    packages/api-react/src/authentication/**,
    packages/api-client/src/admin-users/**,
    packages/api-react/src/admin-users/**,
  ]
sources:
  - kind: file
    path: apps/user-portal/src/app/register/registration-form.tsx
generated: { at: "2026-11-27T00:00:00Z", by: human }
status: stable
---

The User Portal implements email/password sign-in, staged registration, email
confirmation and resend cooldown, forgotten-password reset by emailed code,
password change, and logout. Registration checks normalized email existence first, redirects existing
users to sign-in, gathers profile/country and password data, then routes
the shared `useSignUp` operation through the anonymous same-origin
`POST /api/auth/registrations` BFF. The BFF uses the server-configured tenant,
forwards the exact registration contract, and never creates a session or sets
authentication cookies. Accepted registrations continue to confirmation.
Malformed JSON and non-object bodies return 400 before client creation.
Every registration response uses `no-store`. Transport tests simulate the
trusted proxy chain. Verify actual rate-limit attribution in staging using
`docs/architecture/09-authentication-and-session-management.md`.
Confirmation posts through a same-origin
BFF, creates the cookie session on success, and redirects into the protected
app. Resend timing is based on backend `retryAtUtc` with a small clock-skew
allowance.

Sign-in and confirmation create sessions only through application BFF routes.
Logout clears local cookies even if backend logout is unavailable. Backend
validation is mapped onto known fields while unmapped messages remain
form-level.

Password and Google first factors can return `two_factor_required` instead of
an application session. Both converge on `/sign-in/two-factor`; the browser
sends only an authenticator or recovery code to the BFF, and only successful
verification starts normal authenticated navigation. The Security page owns
setup, enrollment, one-time recovery-code display, regeneration, and disable.
Sensitive setup and recovery results remain ephemeral UI state and are never
persisted.

Security page layout (Trello FE-UI-008): one route, `/security`, with six
`?tab=` sections (`overview`, `password`, `passkeys`, `two-factor`,
`sessions`, `activity`; absent/unknown values show the overview). The URL is
the source of truth: `SecurityTabs` derives the tab from `useSearchParams()`
via `security-tab.ts` and switches with `history.replaceState`. Inactive tabs are unmounted. The overview score uses
three backend facts (two-factor on, one and two passkeys; the password is
never scored or given a status); it is
pending while a query loads and "unavailable" when one fails, never guessed.
Two-factor setup is a three-step dialog (explain, scan + six-digit verify,
recovery codes); its codes step can be left only after "I have saved my
recovery codes" and Finish. Disable and regenerate always require an
authenticator or recovery-code proof. Every session sign-out is confirmed.
Interactive workflow logic lives in pure feature modules
(`two-factor-flow.ts`, `security-actions.ts`,
`password-change-submission.ts`) so it is tested without a DOM. Do not show
password age/strength, passkey last-used, two-factor enrollment date or a
"sign out other sessions" password option: the contracts lack them.
Forgotten-password recovery is Trello FE-UI-020 (email OTP), not this page.

The Security page also lists active sessions (`GET
/api/v1/authentication/sessions`) and paginated recent security activity (`GET
/api/v1/stakeholders/me/security-activity`, cursor-based via `useInfiniteQuery`),
both grouped under the `authentication` domain client and `api-react` module
alongside two-factor security rather than under `profiles`, since they are
security/session concerns despite the stakeholder-scoped security-activity route.
Revoking a session or signing out every other session
(`DELETE /api/v1/authentication/sessions/{sessionId}` and `.../sessions/others`)
invalidates the active-sessions query on success; no optimistic updates are
used. The current session (`isCurrent`) is always sorted first and is not
offered a revoke action here, since revoking it is equivalent to the existing
Logout flow and duplicating that cookie-clearing behavior was judged
unnecessary UX surface. All four operations are authenticated and are
BFF-routed like password/two-factor management: same-origin routes live under
`apps/user-portal/src/app/api/security/sessions/**` and
`.../api/security/security-activity/**`, and `apps/user-portal/src/lib/browser-api.ts`
rewrites the matching backend-shaped request paths to them.
Each security-activity row displays the backend-recorded IP address as a safely
encoded external lookup link and shows the backend-provided coarse location;
the frontend never performs IP geolocation.
Rows cover sign-ins, failed sign-ins (with a mapped `failureReason`), passkey,
two-factor, recovery-code, and password-change events; unknown activity types
or reasons are humanized rather than rejected.

The User Portal also has one GIS-based `Continue with Google` entry on sign-in
and registration. The backend selects immediate authentication, MFA
continuation, existing password-account linking, or profile-only Google
registration. A short-lived
HttpOnly BFF flow cookie carries the opaque continuation; every successful path
uses the normal application session cookies and validated post-authentication
destination. The browser creates that flow only after the customer explicitly
activates `Continue with Google`, so rendering an authentication page never
consumes the backend sign-in rate limit. Once the flow is ready, the portal
renders Google's official GIS button; it does not use the One Tap prompt as a
button substitute.

User Portal passkeys (`/api/v1/authentication/passkeys/**`) are managed on the
Security page's Passkeys tab: the backend binds a friendly name at registration-options
time, then the browser runs `navigator.credentials.create()` and posts the
attestation. List, rename (PATCH), and remove (DELETE) are authenticated BFF
routes under `apps/user-portal/src/app/api/security/passkeys/**`; they
invalidate only the passkeys query. Rows show only backend metadata (no
last-used date exists). `Sign in with passkey` is discoverable/username-less
and may still return `two_factor_required`. Passkey errors have no stable
`code`, so app copy is chosen by HTTP status, and WebAuthn cancellation is a
normal, silent outcome. Unsupported browsers get a disabled, explained control.

New accounts are offered optional passkey setup once, at the protected
`/passkey-setup?returnTo=…` page, after email confirmation or Google
profile-only registration issues their first session. It is never mandatory:
`Skip for now`, an unsupported browser, or an existing passkey continues to the
validated destination. Ordinary sign-ins are not prompted.

The Admin Portal implements password sign-in and logout but adds an admission boundary
(CAF-FE-020): the returned access token must hold any seeded administrative
role (see `infrastructure/authentication-sessions`). A rejected session is
best-effort logged out, cleared, and never stored. Admission is repeated during
protected-route validation/refresh, but the backend remains authoritative for
every privileged operation. Sessions without an administrative role are
redirected to sign-in, never shown the in-shell 403 (`AdminForbidden`), which
is only for backend 403s inside an admitted session; a denied region of a
screen uses `AdminSectionForbidden` so independent regions keep rendering.
Google authentication remains a backend and shared-client capability, but the
Admin Portal has no Google sign-in UI or Google session BFF. User Portal Google
sign-in, registration, and account linking are unaffected.
Navigation items carry the backend `permission` of their page's primary read
(only for live pages; verified against the backend policies) and are
filtered by a `me/permissions` snapshot of the current session; see
`authentication-sessions` for the loading/stale/unavailable/revoked states. Privileged admin
mutations (users, subscription plans, subscription lifecycle) use backend
step-up MFA through one shared server helper, `lib/admin-step-up.ts`
(`withAdminStepUp`); features never implement their own MFA. The browser
submits a fresh authenticator code (and the audit reason the contract takes)
to a narrow same-origin BFF: user actions send `{ code, reason }` in the body;
plan and subscription writes keep the exact backend body and send the code in
the `ADMIN_STEP_UP_CODE_HEADER` (`X-Admin-Step-Up-Code`, exported by
`@template/api-client`), which is never forwarded upstream. The BFF validates
an allowlisted body, verifies the code for the backend operation name and the
exact intended method, path, query and body, then attaches the short-lived,
single-use `X-Step-Up-Authorization` proof to exactly one backend request.
Codes and proofs never enter URLs, logs, caches, or browser-readable
responses; api-react mutations set `retry: false`, and a retry is a new
confirmation with a new code. `describeAdminActionFailure` maps the backend
MFA error codes (`mfa_*`) to "verify again" copy, distinct from a permission 403. Admin sign-in continues a `two_factor_required` outcome like the User Portal:
the opaque challenge lives only in the HttpOnly
`__Host-admin-two-factor-challenge` cookie, `/sign-in` asks for an
authenticator or recovery code, and `/api/auth/session/two-factor` completes
it and applies admin role admission before any session cookie is set.
Administrators enroll their own authenticator on the Admin Portal
`/security` page (sidebar foot "Account security"), which needs only an
admitted session, so there is no MFA-before-enrollment loop. It reuses the
backend two-factor status/setup/verify endpoints through narrow `no-store`
BFF routes under `app/api/v1/authentication/security/two-factor/**`, the
existing api-react hooks (`gcTime: 0`) and the same setup dialog as the User
Portal (`@template/auth-ui`, each portal passing its own intro copy and
error messages); the setup key and recovery codes are component state only. Disable and recovery-code regeneration are deliberately
not offered to admins. `mfa_enrollment_required` in the step-up dialog links
there; `account_locked` from step-up verification is the administrator's
lockout, not a permission failure.

The admin session fetch refreshes only on a 401 without a stable `code` (a
coded 401 such as `mfa_verification_failed` is a domain answer) and never
resends a non-GET `/api/v1/admin/**` request after a refresh
(`shouldRetryRequest`): a privileged write is retried only by a new,
explicit confirmation with a new code. New privileged admin features follow
the same pattern: find the backend `[RequireStepUpMfa]` operation name,
collect code (and reason when the contract has one) in `AdminStepUpDialog`,
post to a feature BFF route that validates an allowlisted body and calls
`withAdminStepUp` with that operation and the exact intended
method/path/query/body, map failures with `describeAdminActionFailure`, set
`retry: false` and invalidate queries only after confirmed success. This is
distinct from User Portal sign-in MFA and recovery flows.

Authentication screens (Trello FE-UI-006) compose the shared `AuthLayout`.
Registration shows Email → Your details (profile and password in one form,
existing schemas combined, DR-014) → Confirm email. A 403 sign-in redirect adds
the presentation-only `reason=email_not_confirmed`, which swaps registration
progress for an "Email not confirmed" warning. Titled alerts come from
app-local mappings (`src/lib/auth-feedback.ts`, admin
`src/lib/sign-in-feedback.ts`) keyed on HTTP status or stable error codes;
passkey cancellation stays silent. Never show attempt counts, lockout
durations, "no account for this email", "keep me signed in", Google identity
or email (the backend returns none), a terms checkbox, or admin passkey
affordances on the sign-in screen. `SignInForm` renders "Forgot password?" only when given
`forgotPasswordHref`; the sign-in page passes `/forgot-password`.

Forgotten-password recovery (Trello FE-UI-020) is one public route,
`/forgot-password`, with app-local steps (email → 6-digit code with new
password and confirmation → done); no reset link, URL token or
`/reset-password`. Both calls use api-react hooks over the existing operations,
rewritten to the anonymous BFF routes, which fold the backend's unknown-email
`404` into the accepted/invalid-code outcomes (no enumeration). The completion
email comes from the accepted step, never an editable field; "Change email"
resets mutations and an attempt guard drops late replies. The backend returns
no cooldown, expiry or stable invalid-code error, so the UI shows no timer and
one combined wrong/expired/used message. Completion revokes all sessions and
returns no tokens: never create a session after a reset. A lost completion
response is reported as unconfirmed, never as "not changed". Workflow rules
live in `src/lib/password-reset.ts`; backend facts are in DR-015 and backend/API
gaps (including the interim unknown-email BFF mapping) are deferred to
BE-DS-006; do not add further BFF workarounds for them.

Keep workflow schemas, copy, navigation, cooldown UI, conflict redirects, and
admission presentation in the owning app. Reusable backend operations and query
adapters remain in `api-client` and `api-react`.
