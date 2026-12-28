# Authentication and session management

[Architecture index](README.md) · [Documentation index](../README.md)

FE-021 added sign-in to the User and Admin portals, FE-022 tightened session storage, FE-023 added coordinated refresh, FE-024 added explicit logout, FE-025 protected dashboard routes, FE-030 added authenticated password changes, CAF-FE-004 added authenticator two-factor authentication to the User Portal, and CAF-FE-005 added passkey (WebAuthn) registration, management, and passwordless sign-in. Each portal owns its `/sign-in` page, validates the form with `@template/forms`, and sends credentials to its own `/api/auth/session` Route Handler. The User Portal also owns the public `/register`, `/confirm-email`, `/sign-in/two-factor`, and `/forgot-password` routes. Access and refresh tokens stay on the server side and are never returned to browser JavaScript.

## Contents

- [Sign-in flow](#sign-in-flow)
- [Google authentication](#google-authentication)
- [Authenticator two-factor authentication](#authenticator-two-factor-authentication)
- [Passkeys](#passkeys)
  - [Registration and management](#registration-and-management)
  - [Passwordless sign-in](#passwordless-sign-in)
- [Registration and email confirmation](#registration-and-email-confirmation)
- [Forgotten-password recovery](#forgotten-password-recovery)
- [Session cookie policy](#session-cookie-policy)
- [Refresh coordination](#refresh-coordination)
- [Logout flow](#logout-flow)
- [Security settings](#security-settings)
- [Protected routes](#protected-routes)
- [Admin authorization boundary](#admin-authorization-boundary)
- [Extension points](#extension-points)

## Sign-in flow

```mermaid
sequenceDiagram
  participant Browser
  participant Portal as Portal /api/auth/session
  participant Backend as .NET Web API
  Browser->>Portal: POST email + password
  Portal->>Backend: POST /api/v1/authentication/sessions + X-Tenant-Id
  alt authenticated
    Backend-->>Portal: access + refresh tokens
    Portal-->>Browser: HttpOnly session cookies + safe metadata
  else two_factor_required (User Portal)
    Backend-->>Portal: opaque challenge + expiry
    Portal-->>Browser: HttpOnly challenge cookie + safe expiry
    Browser->>Portal: POST code to /api/auth/session/two-factor
    Portal->>Backend: code + cookie-held challenge
    Backend-->>Portal: access + refresh tokens
    Portal-->>Browser: expire challenge and set session cookies
  end
  Browser->>Browser: replace with validated returnTo path
```

The form maps response status to application-owned, safe messages. It does not render backend details, account identifiers, tokens, or exception text. `returnTo` accepts only a same-origin absolute path beginning with one slash; missing, external, protocol-relative, and malformed values fall back to `/`. This supplies destination restoration for route guards without creating an open redirect.

When credential sign-in reports that the email is not confirmed, the User Portal does not leave the customer on an error state. It requests a confirmation code, carries the returned resend cooldown, the validated `returnTo` destination and `reason=email_not_confirmed` into `/confirm-email`, and lets the customer complete verification. The reason is presentation only: the page shows an "Email not confirmed" warning instead of registration progress. Successful verification creates the session and continues directly to the validated destination instead of returning to sign-in. The sign-in page's register link, the registration form's sign-in links, and the registration-to-confirmation redirect also carry a non-default validated `returnTo` (`createRegistrationHref`, `createSignInHref`, `createEmailConfirmationDestination`), so a destination such as `/billing/checkout?planId=…` survives switching between sign-in and registration.

The portal's server API client adds the configured `X-Tenant-Id` header to sign-in, refresh, logout, registration, and every other backend operation. Route protection uses the same server tenant setting. The shared configuration defaults to the template tenant and still allows a deployment-specific override.

## Google authentication

The User Portal exposes one `Continue with Google` entry on both `/sign-in` and `/register`. Both entries use the same Google Identity Services (GIS) flow; the page on which it starts does not decide whether the customer is signing in or registering. The .NET backend verifies the Google credential and returns the authoritative `authenticated`, `two_factor_required`, `link_required`, or `registration_required` outcome.

The Admin Portal deliberately exposes password sign-in only. The backend and
shared API client still support Google authentication, but there is no Admin
Portal Google UI or `/api/auth/session/google` BFF route. This portal boundary
does not affect User Portal Google sign-in, registration, or account linking.

Rendering either page only loads GIS. The same-origin flow-start request is deferred until the customer explicitly activates `Continue with Google`; the returned nonce is then supplied to GIS before the official Google button is rendered. The customer activates that GIS-owned button to open Google's popup. This explicit preparation step prevents passive page visits, React development remounts, or unrelated form interaction from consuming the backend sign-in rate limit. The portal does not use the Google One Tap prompt as a substitute for the button because its FedCM lifecycle and status callbacks do not match this server-issued, per-attempt nonce flow.

```mermaid
sequenceDiagram
  participant Browser
  participant BFF as User Portal BFF
  participant Google as Google Identity Services
  participant Backend as .NET Web API
  Browser->>BFF: POST /api/auth/google/flow
  BFF->>Backend: POST /api/v1/authentication/google/flows
  Backend-->>BFF: opaque flow token + nonce + expiry
  BFF-->>Browser: nonce + expiry, with flow token in HttpOnly cookie
  Browser->>Google: GIS request with public client ID + nonce
  Google-->>Browser: ID credential
  Browser->>BFF: POST credential to /api/auth/session/google
  BFF->>Backend: ID token + cookie-held flow token
  alt authenticated
    Backend-->>BFF: application access + refresh tokens
    BFF-->>Browser: normal session cookies + safe metadata
  else two_factor_required
    Backend-->>BFF: opaque MFA challenge + expiry
    BFF-->>Browser: HttpOnly MFA cookie + safe expiry
    Note over BFF: Google flow cookie is cleared
  else link_required
    Backend-->>BFF: stable continuation outcome
    Browser->>BFF: existing password to /api/auth/google/link
    BFF->>Backend: password + cookie-held flow token
    Backend-->>BFF: application access + refresh tokens
    BFF-->>Browser: normal session cookies + safe metadata
  else registration_required
    Backend-->>BFF: stable continuation outcome
    Browser->>BFF: first name + last name + country
    BFF->>Backend: profile + cookie-held flow token
    Backend-->>BFF: application access + refresh tokens
    BFF-->>Browser: normal session cookies + safe metadata
  end
```

The temporary `__Host-user-google-auth-flow` cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, host-only, path-rooted, and expires with the backend's five-to-ten-minute flow lifetime. Browser JavaScript receives the nonce but never the opaque flow token. The Google ID credential exists only in the GIS callback long enough to post to the same-origin BFF; it is not decoded as trusted identity, persisted, or put in a URL. The BFF clears the flow cookie after successful authentication, after ownership passes to an MFA challenge, and on terminal invalid, expired, or consumed flow errors. It preserves the cookie only for the link and registration continuation outcomes.

An existing Google link creates the normal application session immediately. An existing password account switches to a password-confirmation form and links through the backend before issuing that same session. A new account collects only editable first name, last name, and country values; it does not ask for the Google email or a password. All three successful paths use `setSessionCookies(...)`, return only expiry/token-type metadata, and apply the existing validated `returnTo` redirect. Stable backend codes drive invalid-credential, expired/invalid flow, locked-account, email-verification, and rate-limit presentation; UI code never parses ProblemDetails English text.

## Authenticator two-factor authentication

Password and Google authentication now share the same boundary between a successful first factor and a fully authenticated application session. The backend returns a discriminated `authenticated` result with tokens or `two_factor_required` with an opaque challenge and expiry. For the latter, the User Portal BFF clears any stale session cookies, stores the challenge and its expiry in the short-lived `__Host-user-two-factor-challenge` cookie, and returns only `{ status, expiresAtUtc }` to browser JavaScript. The challenge is never placed in React state, TanStack Query, browser storage, logs, or a URL.

`/sign-in/two-factor` is a public continuation page. It reads only safe challenge metadata through `GET /api/auth/session/two-factor`; authenticator and recovery-code submissions contain only the verification method and code. `POST /api/auth/session/two-factor` adds the cookie-held challenge before calling the backend. A successful response creates the normal access and refresh cookies and expires the challenge cookie. Incorrect codes preserve the challenge while attempts remain; expired, consumed, invalid, or exhausted challenges clear it. `DELETE` cancels locally and lets the customer restart. The validated `returnTo` path is preserved, but no sensitive continuation value is included in it.

The `/security` page owns authenticator management. Its browser API adapter maps the handwritten authenticated operations to same-origin BFF routes for status, setup, enrollment verification, recovery-code regeneration, and disable. Setup secrets and generated recovery codes exist only in the mounted UI/mutation result; the sensitive mutations use zero cache retention and are reset when their one-time result is dismissed. QR rendering uses the backend-provided `otpauth://` URI, and the manual key is never copied into storage or analytics. Regeneration and disable require a current authenticator or recovery-code proof and invalidate the shared two-factor status query.

ASP.NET Core Identity remains the owner of authenticator secrets and single-use recovery codes. The frontend never persists either value and cannot redisplay recovery codes after the user dismisses them; regeneration is the only way to obtain a new set.

## Passkeys

Passkeys use the backend's ASP.NET Core Identity WebAuthn implementation. Browser JavaScript only runs the native WebAuthn ceremony; the backend issues every challenge, keeps the ceremony state behind an opaque single-use `flowToken`, and verifies attestation and assertion responses. The frontend never sees credential private keys and implements no cryptography.

| Operation                                           | Backend endpoint                                                  | Browser path                                           |
| --------------------------------------------------- | ----------------------------------------------------------------- | ------------------------------------------------------ |
| Registration options (`{ name }`)                   | `POST /api/v1/authentication/passkeys/registration-options`       | `POST /api/security/passkeys/registration-options`     |
| Complete registration (`{ flowToken, credential }`) | `POST /api/v1/authentication/passkeys/registrations`              | `POST /api/security/passkeys/registrations`            |
| List passkeys                                       | `GET /api/v1/authentication/passkeys`                             | `GET /api/security/passkeys`                           |
| Rename (`{ name }`) / remove                        | `PATCH`/`DELETE /api/v1/authentication/passkeys/{credentialId}`   | `PATCH`/`DELETE /api/security/passkeys/{credentialId}` |
| Sign-in options                                     | `POST /api/v1/authentication/passkeys/authentication-options`     | `POST /api/auth/passkey/options`                       |
| Complete sign-in (`{ flowToken, credential }`)      | `POST /api/v1/authentication/passkeys/authentication-completions` | `POST /api/auth/session/passkey`                       |

### Registration and management

```mermaid
sequenceDiagram
  participant Browser
  participant BFF as User Portal /api/security/passkeys
  participant Backend as .NET Web API
  Browser->>BFF: POST registration-options { name }
  BFF->>Backend: bearer token from HttpOnly cookie
  Backend-->>Browser: flowToken + WebAuthn creation options + expiry
  Browser->>Browser: Convert base64url to ArrayBuffer and call navigator.credentials.create()
  Browser->>BFF: POST registrations { flowToken, attestation JSON }
  BFF->>Backend: Verify challenge, origin and attestation, then store credential
  Backend-->>Browser: 201 passkey metadata
  Browser->>Browser: invalidate the passkeys query
```

The Security page's Passkeys tab (`/security?tab=passkeys`) hosts passkey management. The friendly name is collected before the ceremony because the backend binds it to the registration flow; renaming later uses the PATCH endpoint. Registration is repeatable, and the backend's `excludeCredentials` makes an authenticator that already holds a passkey for the account fail with `InvalidStateError`, which is shown as a duplicate. The registration flow token is bound server-side to the authenticated user, stakeholder, and tenant, so it travels through browser memory only for the duration of one ceremony; its mutation result is not retained in the query cache. Rows show only backend-supplied metadata: name, creation date, transport hints, and synced/backup state. The backend does not return a last-used date, so none is displayed. Removal requires a confirmation dialog. Registration, rename, and removal invalidate only `['authentication', 'security', 'passkeys']`; no optimistic updates are used. Every management call is authenticated through `/api/security/**`, so an expired access token uses the normal coordinated refresh, and the backend scopes each credential ID to the signed-in user.

### First-sign-in passkey prompt

A newly registered customer is offered a passkey once, immediately after their first session is issued. Successful email confirmation and Google profile-only registration navigate to the protected `/passkey-setup?returnTo=…` page (built by `createPasskeySetupDestination`, which reuses `safeSignInDestination`) instead of going straight to the destination. The page pre-fills an editable passkey name derived from the user agent (for example, `Windows PC` or `iPhone`) and runs the same `registerPasskey` workflow as the Security card. Setup is optional: `Skip for now` continues to the destination, and so does `Continue` on a browser without WebAuthn. After a successful registration the page continues to the destination immediately; it records only the passkey's friendly name in `sessionStorage`, and the dashboard shell's `PasskeyAddedModal` reads and clears it to show a one-time confirmation. Storage failures only skip that confirmation. Customers who already have a passkey are forwarded without seeing the prompt. Ordinary sign-ins, Google sign-in to an existing account, and account linking never show it; the Security card remains the place to add passkeys later.

### Passwordless sign-in

The backend issues discoverable-credential (username-less) options, so `Sign in with passkey` needs no email. Password and Google sign-in are unchanged and remain available.

```mermaid
sequenceDiagram
  participant Browser
  participant BFF as User Portal BFF
  participant Backend as .NET Web API
  Browser->>BFF: POST /api/auth/passkey/options
  BFF->>Backend: POST authentication-options + X-Tenant-Id
  Backend-->>BFF: flowToken + WebAuthn request options + expiry
  BFF-->>Browser: Request options only, with flowToken in HttpOnly cookie
  Browser->>Browser: Call navigator.credentials.get() and serialize assertion
  Browser->>BFF: POST /api/auth/session/passkey { credential }
  BFF->>Backend: assertion + cookie-held flowToken
  alt authenticated
    Backend-->>BFF: access + refresh tokens
    BFF-->>Browser: setSessionCookies(...) + safe metadata
  else two_factor_required
    Backend-->>BFF: opaque MFA challenge + expiry
    BFF-->>Browser: existing HttpOnly two-factor challenge cookie
  end
  Note over BFF: the passkey flow cookie is cleared after every completion attempt
  Browser->>Browser: validated returnTo, or /sign-in/two-factor
```

The `__Host-user-passkey-sign-in-flow` cookie is `HttpOnly`, `Secure`, `SameSite=Lax`, host-only, path-rooted, and expires with the backend flow. The backend consumes a flow on its first completion attempt, so the BFF clears the cookie after success, two-factor continuation, and every failure. If the user cancels the native prompt, the browser calls `DELETE /api/auth/session/passkey` to clear it. Passkey sign-in does not bypass MFA: a `two_factor_required` outcome reuses the existing challenge cookie and `/sign-in/two-factor` page. The passkey endpoint names the access-token expiry `accessTokenExpiresAtUtc`, unlike the other session endpoints, so the BFF adapts it to the shared session shape and then calls the same `setSessionCookies` used by password and Google sign-in. No new session format exists. Passkey BFF responses are sent with `Cache-Control: no-store`, and assertions are never logged.

### Errors and compatibility

Both entry points use `isWebAuthnSupported()`, which requires a secure context, `PublicKeyCredential`, and `navigator.credentials`. Unsupported browsers see a disabled control with an explanation, while other methods stay usable. Native `NotAllowedError`/`AbortError` is treated as normal cancellation: no error banner is shown, nothing is logged, and pending state is cleared. Browsers intentionally report "no matching passkey" and timeouts the same way. Passkey errors carry no stable backend `code`, so copy is chosen by HTTP status:

| Status | Registration                                     | Sign-in                               |
| ------ | ------------------------------------------------ | ------------------------------------- |
| 400    | Invalid attestation or name validation           | Invalid flow or credential payload    |
| 401    | Session expired (refresh, then sign-in redirect) | Assertion rejected                    |
| 403    | Session cannot manage passkeys                   | Email not verified or tenant mismatch |
| 409    | Flow already used or duplicate credential        | Flow already used (replay)            |
| 410    | Challenge expired                                | Challenge expired                     |
| 423    | —                                                | Account locked                        |

Messages are app-owned, actionable, and distinct from password-failure copy. Backend details are never shown.

### Testing

`webauthn.test.ts` covers base64url round trips, invalid input, option conversion, registration and assertion serialization including optional and null fields, support detection, and error classification against injected WebAuthn environments. `passkey-operations.test.ts` checks HTTP paths, methods, bodies, and encoded credential IDs at the MSW boundary. `passkeys.test.ts` in `api-react` checks query keys and passkey-only invalidation. User Portal tests cover the browser-to-BFF workflows with injected fetch and ceremony functions, the BFF routes (cookie attributes, token-free payloads, two-factor hand-off, and failures that never create a session), browser API rewrites, and static rendering of the card and sign-in control. No physical authenticator is required.

## Registration and email confirmation

The User Portal implements registration as an app-owned workflow shown as three steps (Email, Your details, Confirm email; Trello FE-UI-006 adopted the design's grouping, DR-014). It first posts the normalized email to `/api/v1/authentication/email-existence-checks`. Existing accounts are sent to `/sign-in` with a validated email query value, which pre-populates the email field and leaves the password field ready. New accounts continue to a single "Your details" form with first name, last name, a searchable country selector, and the password and its confirmation; it validates with the existing profile and password schemas combined (`profileSchema.and(passwordSchema)`), and backend validation errors map onto all five fields. The third step is `/confirm-email`; the step state stays in the page, never in the URL. The selector reads public reference data and submits the selected country's UUID as `countryId`.

The password schema mirrors the Web API rules: at least eight characters with an uppercase letter, lowercase letter, digit, and non-alphanumeric character. Confirmation must match. This gives immediate guidance, while backend validation remains authoritative and is mapped back to the known fields.

The completed payload is sent through the handwritten `authentication.signUp` operation. The User Portal browser adapter matches that exact operation path and `POST` method and rewrites it to the same-origin `POST /api/auth/registrations` Route Handler; Google and passkey registration operations do not match this rewrite. The BFF uses the anonymous server API client, so the configured server tenant remains authoritative, trusted proxy metadata (including the proxy-appended client IP) is forwarded under the shared policy, and browser-supplied tenant headers cannot override deployment configuration. It forwards the registration request and backend problem contract unchanged, returns the backend's `202 Accepted` response, and sets no authentication cookies. An accepted registration navigates to `/confirm-email` with the email address and the backend's `retryAtUtc` cooldown. The page presents the six-character code as six coordinated inputs. It sends the combined value to its same-origin `/api/auth/email-confirmations` Route Handler, which calls the handwritten backend operation, stores the returned session tokens in HttpOnly cookies, and returns only non-sensitive session metadata to the browser. Its resend action remains disabled until five seconds after the backend timestamp to absorb small client/server clock differences, then calls `authentication.requestEmailConfirmationCode` and replaces the cooldown with the returned `retryAtUtc`. Successful confirmation continues to the optional [first-sign-in passkey prompt](#first-sign-in-passkey-prompt), and then to the validated destination; registration defaults to `/dashboard`. A conflict during the final registration request is treated like an existing-email result, covering the race between the initial check and submission.

Malformed JSON and non-object bodies return a 400 `validation_failed` problem before the BFF creates a client. The backend validates fields and business rules. Every registration response carries `Cache-Control: no-store`.

**Staging verification.** Transport tests simulate the proxy chain. To verify the deployed chain, compare the browser tenant with the server tenant and check that only trusted ingress reaches the portal listener. Follow the [proxy configuration](./10-ci-cd-and-deployment.md) for the API hop.

Submit synthetic registrations from two distinct public IPs through HTTPS. Include a forged `X-Forwarded-For` value and use correlation IDs to compare ingress observations with backend client addresses and rate-limit partitions. Confirm each partition uses its observed address. Reach the registration limit from one address and verify its 429 response while the other address retains its allowance. Check that direct external access to the portal listener is blocked.

## Forgotten-password recovery

Trello FE-UI-020 adds email one-time-code password reset to the User Portal. There is no reset link, URL token, or `/reset-password` route: the public `/forgot-password` page holds three app-local steps (email, code and new password, done) in React state, so a reload starts again at the email step. `SignInForm` links to it through `forgotPasswordHref`, keeping a validated `returnTo`.

```mermaid
sequenceDiagram
  participant Browser
  participant BFF as User Portal BFF
  participant Backend
  Browser->>BFF: POST /api/auth/password-resets { email }
  BFF->>Backend: POST /api/v1/authentication/password-resets
  Backend-->>BFF: 202 message (404 for an unknown email)
  BFF-->>Browser: 202 message (404 folded into 202)
  Browser->>BFF: POST /api/auth/password-resets/completions { email, otp, password, confirmPassword }
  BFF->>Backend: POST /api/v1/authentication/password-resets/completions
  Backend-->>BFF: 200 message, or 400 problem
  BFF-->>Browser: 200 message, no cookies
```

- **Transport.** `useRequestPasswordReset` and `useCompletePasswordReset` wrap the existing handwritten operations; the User Portal browser adapter rewrites both to the anonymous same-origin Route Handlers, which forward only the contract fields through an anonymous server client (tenant header preserved) and answer with `Cache-Control: no-store`. The mutations use `gcTime: 0` and `retry: false`, and the completion mutation is reset as soon as each current attempt settles (success or failure), so the code and passwords are not kept as mutation variables; a stale attempt never resets newer state. Recoverable failures keep the form values for a retry.
- **Enumeration.** The backend returns `404` for an unknown email on both operations. The BFF answers a request exactly like an accepted one and a completion like an invalid code; copy says "If an account uses this address" and never claims delivery.
- **Code and password.** The code is a string of exactly six ASCII digits (leading zeroes kept, pasting supported) entered with `ConfirmationCodeField`; it is never auto-submitted. Local validation mirrors the Web API password policy and requires a matching confirmation; passwords are sent unmodified. The email sent with a completion comes from the accepted request step, never from an editable field, and "Change email" unmounts the code form, resets both mutations and advances an attempt guard so late replies are ignored.
- **Backend behaviour (verified in `BackendProjectTemplate`).** Codes are six random digits, live two minutes, are single-use, and are discarded after five wrong attempts. A request while a code is active sends nothing, and the response carries no cooldown or expiry, so the UI shows no countdown and its resend notice says an unexpired code stays valid. Wrong, expired, used and exhausted codes share one `400` problem without a stable code, shown as one combined message; `400` with field errors maps to the form; `429` (the `PasswordResetPolicy`, 5 per 15 minutes per client IP across both operations) shows a generic wait message. Completion revokes every session of the account and returns no tokens, so the done step says all sessions were signed out and links to `/sign-in`; no session or cookie is created. No success notification is sent.
- **Focus and feedback.** Each step moves focus to its first field (code box, or email after "Change email"); the done step focuses its region so the heading is announced. Fields stay enabled during submission and the resend control uses `aria-disabled`, so focus is never dropped; errors use `AuthFeedbackAlert` (`role="alert"`). A network or server failure on completion says the outcome could not be confirmed, never that the password was unchanged.
- **Gaps (deferred to BE-DS-006 (https://trello.com/c/s9tsnAcK)).** No machine-readable invalid-code error, no cooldown/expiry data, `Retry-After` not forwarded by the BFF, the code is consumed before ASP.NET Identity validates the password, and rate-limit partitioning by client IP sees the BFF unless forwarded headers are honoured. See DR-015 in `docs/design-system/discrepancy-register.md`.

## Session cookie policy

Each portal keeps the access and refresh token in separate cookies. Only Route Handlers and server API clients read them.

| Portal | Access token           | Refresh token                  |
| ------ | ---------------------- | ------------------------------ |
| User   | `__Host-user-session`  | `__Host-user-refresh-session`  |
| Admin  | `__Host-admin-session` | `__Host-admin-refresh-session` |

All four cookies are `HttpOnly`, `Secure`, `SameSite=Lax`, `Path=/`, and high priority. The `__Host-` prefix also prevents a `Domain` attribute, so these cookies cannot be widened to sibling subdomains. The User and Admin names are deliberately different because browser cookies are not isolated by port during local development.

Google authentication and MFA additionally use the short-lived `__Host-user-google-auth-flow` and `__Host-user-two-factor-challenge` continuation cookies described above. Neither is an application session and neither can authorize protected requests.

Cookie expiry is the backend token expiry minus 60 seconds. That buffer stops the portals from using a token right at the edge of its validity and gives refresh coordination a clear point to refresh early. The refresh cookie is persistent, so reloading or reopening the browser does not lose it before that adjusted expiry. Authentication tokens are never written to `localStorage` or `sessionStorage`; the dashboard theme and non-sensitive lifecycle metadata use local storage.

`src/lib/session-cookies.ts` is the single place that creates and clears these cookies. Login, Google login, and refresh rotation use the same setter. Logout and terminal refresh failures use the same clearer. Secure cookies work on `localhost` during development; every non-local deployment must use HTTPS.

## Refresh coordination

Both portals export `authenticatedFetch` from `src/lib/api.ts` for client workflows that call a same-origin BFF endpoint. Each portal configures the reusable `createBffSessionFetch` helper from `@template/api-client/browser` with its authentication, session, and sign-in paths. The helper delegates concurrency and retry decisions to `createRefreshCoordinatedFetch`; neither helper replaces the global `fetch` function or attaches portal cookies to the backend API origin.

When an eligible request returns 401, the wrapper posts to `/api/auth/session/refresh`. Requests that fail together wait on the same refresh promise. Participating tabs in the same portal also use a portal-scoped Web Lock and a non-sensitive lifecycle generation: the lock holder rechecks the generation before rotating, so a tab that waited for another tab's successful refresh reuses the new cookie-backed session instead of rotating again. BroadcastChannel announces refresh and termination; a storage event carries the same lifecycle-only notification when BroadcastChannel is unavailable. If these APIs are unavailable, the original safe same-tab promise/version coordination remains. User and Admin scopes are distinct.

The retry uses the underlying Fetch implementation instead of calling the wrapper again. Initial and retried responses go through the same classification: if the retry also returns a session 401, or either portal receives `403 session_inactive`, the session ends without another refresh attempt; any other answer, including an ordinary permission 403 or a domain 401, is returned to the caller unchanged. Authentication routes, the sign-in page, and cross-origin requests never enter refresh coordination, which removes the other paths that could create a loop.

If refresh fails for any reason, the refresh Route Handler clears both cookies. The browser then makes a best-effort `DELETE /api/auth/session` call and redirects to `/sign-in` with the current local path in `returnTo`. Concurrent failures share that cleanup and redirect as well as the refresh request.

**Termination takes precedence over refresh.** The portal marks the lifecycle terminating before awaiting private cancellation and any local refresh. The same portal Web Lock serializes browser refresh, final authentication and logout. A queued refresh rechecks generation and ownership. Logout checks the lifecycle again inside the lock and shares the recorded result with concurrent callers. A remote tab hides private content immediately and waits up to ten seconds for the outcome. If the initiating tab disappears, it reports unconfirmed cleanup. Navigation and private-state cleanup check ownership again after asynchronous work.

The portal reconciles stored termination after constructing its session handle and callbacks. A protected tab can therefore apply a completed outcome or join a pending logout even if it missed the original notification. Public authentication pages remain usable. A snapshot can synchronously trigger replacement cleanup. Logout checks the local epoch after that call and abandons the operation if ownership changed.

Password, Google and passkey responses requiring MFA clear the previous session cookies and set a challenge. Before releasing the lock, the portal records a random attempt identifier and the local cleanup outcome. A queued logout then skips DELETE, which would clear the new challenge. Backend revocation remains unconfirmed because the old access cookie is gone. Only successful verification starts a new authenticated lifecycle. The lock is free while the user enters a code. Google linking and registration retain their existing continuation flow. A mounted Google button resets after a queued operation is cancelled and obtains a fresh nonce on retry. Disposed attempts cannot update the button.

Successful authentication replaces the lifecycle. BroadcastChannel and storage events prompt tabs to reconcile the validated record with their previous observation. Focus, visibility changes and page restoration also reconcile missed events. Protected tabs cancel obsolete reads, clear their private data and reload the current page. Public authentication pages keep their form state. Responses from an obsolete lifecycle are discarded, including answers arriving during replay classification. The metadata carries a random identifier, generation, termination state and the safe logout result. Restricted storage or unavailable locks limit coordination to the local tab.

Refresh rotation never starts or repeats MFA. Once second-factor verification has created a backend `AuthenticationSession`, the existing access/refresh rotation behaves exactly like any other authenticated session. Security-sensitive MFA changes may invalidate that session in the backend; the existing refresh-failure path then clears cookies and returns the user to sign-in.

Authenticated client-side features must use `authenticatedFetch` for their same-origin Route Handler calls. The User Portal supplies that fetch implementation to its `browserApi` adapter and rewrites the profile update operation to `/api/profile`; public and CORS-approved operations retain their backend URLs. The local handler uses the server client to attach the HttpOnly access token, so browser JavaScript never receives authentication cookies or token material.

## Logout flow

```mermaid
sequenceDiagram
  participant Browser
  participant Cache as TanStack Query
  participant Portal as Portal /api/auth/session
  participant Backend as .NET Web API
  Browser->>Cache: cancel active private queries
  Browser->>Portal: DELETE /api/auth/session
  Portal->>Backend: POST /api/v1/authentication/sessions/logout
  alt Backend logout succeeds
    Backend-->>Portal: 204
  else Session expired or backend unavailable
    Backend-->>Portal: error
  end
  Portal-->>Browser: expire cookies + no-store JSON result
  Browser->>Cache: clear all cached server state
  Browser->>Browser: full navigation to local /sign-in
```

Each portal adds an app-owned `LogoutButton` to its profile menu. Both portals use a latched `src/lib/logout.ts` termination workflow that cancels active queries, waits for an in-flight browser refresh, calls the same-origin session endpoint, clears private Query Client state, and navigates to the current portal's `/sign-in` page. A termination notice immediately makes other participating tabs stop refresh/replay, clear private data, and navigate without rebroadcast loops. A successful password, MFA, passkey, Google, or registration authentication creates a new random lifecycle identifier; delayed answers and messages from an older lifecycle cannot replay or clear the new lifecycle's data.

**Admin session termination.** The Admin Portal ends a session through one workflow, `logoutPortalSession`, for every trigger: sign-out, eligibility revoked, `403 session_inactive` (initial or retried response), a failed refresh, and a retried request that is still unauthenticated. Components call `terminatePortalSession` (`lib/session-fetch.ts`), and the transport delegates its expiry to the same workflow through `createBffSession`'s `onSessionExpired` callback (the shared package imports nothing from the portal). The workflow:

1. Latches the termination synchronously; concurrent triggers share the one operation (one BFF logout, one redirect). A later trigger with a reason (eligibility revoked) still decides the sign-in notice; a session expiry keeps its validated `returnTo`.
2. Stops browser refreshes and replays (`beginTermination`). The shell stops polling permissions and renders a neutral "Signing you out…" state, so nothing privileged stays on screen.
3. Cancels private queries (a failure is ignored).
4. Waits for any refresh already in flight.
5. Calls BFF `DELETE /api/auth/session`, which ends the backend session and clears the HttpOnly cookies.
6. Clears the query client (registered by the shell with `registerPrivateData`, so transport-started terminations clear it too) and redirects with a full page load.

An unreachable BFF or invalid response leaves both cleanup and revocation unconfirmed. A legacy 204 confirms local cleanup only. The explicit JSON result distinguishes confirmed revocation, prior inactivity and unconfirmed revocation. Sign-in explains the difference and retains the validated return destination for expiry. Administrative access removal and unconfirmed logout appear together when both apply.

Limits the browser coordinator cannot enforce: Web Locks and messaging work only among supported same-origin browser contexts, and a page navigation already in flight can have the server-side proxy refresh and return a late `Set-Cookie` after browser logout. Browser lifecycle checks cannot stop the browser applying that header. Those cookies still belong to the backend session that confirmed logout revoked, so backend authorization and revocation remain the security boundary. Definitively ordering proxy refresh, refresh-token rotation, and logout would require a backend transactional/rotation follow-up; the frontend does not claim to solve that race.

The Route Handler always attempts the backend logout operation and always expires that portal's access, refresh, and continuation cookies. Its no-store JSON result distinguishes confirmed backend revocation, an explicitly established `session_inactive`, and unconfirmed backend revocation while separately confirming local cookie cleanup. It never treats every upstream 401 or exception as proof of revocation. An unreachable BFF is separately observable by the browser fetch failing. Both portal workflows clear page-private data in every case, but show `notice=sign_out_unconfirmed` unless backend revocation (or explicit prior inactivity) was confirmed, giving the user a safe retry path without claiming that closing one tab clears HttpOnly cookies.

## Security settings

The protected User Portal `/security` page collects the current password, a new password, and its confirmation. Local validation mirrors the registration policy and also requires the new password to differ from the current value. The form clears every password field after a successful change and displays only normalized, safe errors. Structured backend policy errors are mapped to the matching field; the application does not log or cache submitted password values.

Browser requests use the `authentication.changePassword` mutation, which the User Portal adapter rewrites to `PUT /api/security/password`. That same-origin Route Handler sits outside the reserved `/api/auth/` session-management prefix, so an expired access token enters the normal coordinated refresh-and-retry flow. The handler reads the HttpOnly session through the request-scoped server client and forwards `PUT /api/v1/authentication/password` with `{ currentPassword, newPassword, confirmNewPassword }`. The expected backend success response is `204 No Content`. The backend operation is the authoritative source for current-password verification and password-policy outcomes; its implementation and OpenAPI contract must use this shape before the integrated flow can succeed.

Two-factor and passkey management follow the same authenticated BFF rule under `/api/security/two-factor/**` and `/api/security/passkeys/**`; React never attaches or reads the access token directly.

## Protected routes

Each dashboard app exports a Next.js `proxy` from `src/proxy.ts`. The matcher runs it for portal page requests while excluding authentication APIs, Next.js assets, and application static files. `/sign-in` is explicitly public in both portals; `/register`, `/confirm-email`, `/sign-in/two-factor`, and `/forgot-password` are also public in the User Portal (exact paths in `src/lib/public-paths.ts`). Every other matched page is resolved before React rendering, so an unauthenticated request cannot briefly render the dashboard shell or page content.

```mermaid
flowchart TD
  Request[Portal page request] --> Public{Public auth page?}
  Public -->|Yes| Allow[Continue request]
  Public -->|No| Access{Active access cookie?}
  Access -->|Yes| Allow
  Access -->|No| Refresh{Refresh cookie present?}
  Refresh -->|No| Redirect[Clear cookies and redirect to sign-in]
  Refresh -->|Yes| Backend[Rotate token through backend]
  Backend -->|Valid session| Cookies[Set rotated cookies]
  Cookies --> Allow
  Backend -->|Invalid, expired, or unauthorized| Redirect
```

`resolveRouteSession`, `hasActiveAccessToken`, and `createSignInRedirectUrl` live with the reusable authentication client. The access-token check rejects malformed tokens and tokens outside their `nbf`/`exp` window. Because the backend refresh token is opaque and rotating, the proxy sends it to `/api/v1/authentication/sessions/refresh` before admitting a request that no longer has an active access cookie. Concurrent guards in one portal process share that rotation through `createSessionRefreshCoordinator`; Admin renewal also repeats the admission check before persisting the rotated session.

Redirects use the current portal origin and preserve the requested pathname and query in `returnTo`; URL fragments are not available in an HTTP request. The sign-in page applies its existing local-path validation before restoring that value. Failed guards clear both portal cookies. This proxy check prevents normal unauthenticated page rendering, but it does not replace backend authentication or authorization: private data must still come from backend endpoints that validate the signed access token and enforce the relevant policy.

Later Epic 08 stories own permission-aware controls.

## Admin authorization boundary

The Admin Portal admits a session when its access token holds any of the backend's four seeded administrative roles: `Administrator`, `ComplianceOfficer`, `FinanceOfficer`, or `SupportAgent` (CAF-FE-020). The roles and the decision live in one place, `apps/admin-portal/src/lib/admin-admission.ts`, which accepts the backend's `role` claim (one string, or an array when several roles are held) and, for compatibility, the `roles` and ASP.NET role-claim URI shapes. Role names match the backend catalogue exactly. Customer-only accounts are denied, and a missing claim, a claim that is not a string or an array of strings, or an undecodable token fails closed even when another claim names an administrative role. The same decision runs on password, Google and two-factor sign-in, on the BFF refresh route, on the proxy's existing-token check, and on every token the proxy refreshes. A rejected session is answered with `403` (sign-in and BFF refresh) or a sign-in redirect (proxy); its tokens are never persisted or returned to the browser, Admin cookies are cleared, and a best-effort backend logout ends it. The earlier `ADMIN_REQUIRED_ROLE` setting is removed; a host that still sets it is unaffected because unknown server variables are ignored.

Admission is not authorization. The backend issues role claims as client information only and authorizes every administrative endpoint from current Identity role membership, so a role grant or revocation applies to the next request even with an already-issued token. Admission therefore narrows who can open the portal; it never decides what an admitted administrator may see. Inside an admitted session an ordinary `403` stays a permission answer. Explicit `403 session_inactive` terminates the session without refresh. A page whose primary read is denied renders `AdminForbidden`; a single denied region of a screen (`AdminSection` state `forbidden`, or a drill-down list) renders the compact `AdminSectionForbidden` while independent regions keep rendering. `adminReadFailure` classifies a failed read: only `403` becomes `forbidden`, and `401`, `404`, `5xx` and network failures stay distinct errors; none substitutes sample data.

The shell reads the caller's effective permissions once for the whole shell (never per section; features that need them share the same cached query) through `GET /api/v1/authentication/me/permissions` (backend BE-AUTH-02, proxied by a `no-store` BFF route). Hiding a link never replaces backend enforcement: direct URLs still reach the page and the backend denies the read. The account summary shows the backend-reported role names. `components/admin-access-state.ts` turns the read into one of five states:

| State         | When                                                     | Shell behaviour                                                                                                                                                                                                                                                                                                           |
| ------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `loading`     | First read of the session in flight                      | Only destinations without a `permission` show, with a small loading indicator, so no item appears and then disappears                                                                                                                                                                                                     |
| `ready`       | `200` with `isAdminPortalEligible: true`                 | Items whose page's primary read needs a permission the caller lacks are hidden (`permission` in `config/navigation.ts`, from the backend endpoint policies; pages without a live read are never hidden). An empty permission list is a valid answer: the administrator stays admitted with only unrestricted destinations |
| `stale`       | A background revalidation failed after a successful read | The last snapshot of this session keeps filtering the navigation; a non-blocking warning with **Retry** and the request id appears above the page                                                                                                                                                                         |
| `unavailable` | The first read failed (5xx, network, malformed body)     | Every item shows (graceful degradation), with the same warning and **Retry**. A failure is never read as "no permissions" or "ineligible" and never signs out                                                                                                                                                             |
| `revoked`     | `200` with `isAdminPortalEligible: false`                | No privileged content renders. The shared termination workflow runs once (BFF logout clears the session cookies, the query cache is cleared) and sign-in opens with `?notice=admin_access_revoked`. Concurrent terminations share one request; the sign-in page is outside the shell and the proxy, so nothing loops      |

**Freshness.** Three separate mechanisms keep the shell's permissions current. The **stale time** (30 seconds, the client default, stated explicitly) only decides whether a snapshot is fresh; it schedules no request by itself. **Polling** (`CURRENT_PERMISSIONS_REFETCH_INTERVAL_MS`, 60 seconds) revalidates while the shell observes the query and the tab is visible; TanStack skips ticks while the document is hidden (`refetchIntervalInBackground: false`) and never runs two fetches of the query at once. Polling is needed because the shell stays mounted across client navigation, so nothing else would refetch. **Events** revalidate a stale snapshot when the window regains focus (the client default is off) or the network reconnects, and invalidate it after a browser session refresh (`onSessionRefreshed`; proxy-side refreshes are invisible to the browser and are covered by polling and focus) and after assigning or removing a role, because the browser does not know its own user id and the target may be the caller. A visible, online tab therefore normally reflects a role change within about a minute; a background tab, network failures or browser timer throttling can delay it. This bounds navigation freshness only and is not a revocation guarantee: the backend authorizes every request. Polling stops when the session terminates (the shell disables the observer). The cache is cleared at termination and before entering the portal after sign-in. Admin sign-in then uses a full-document `window.location.replace` to the validated destination so a protected-route redirect prefetched before the cookies were set cannot be reused by the App Router. A snapshot therefore always belongs to the session that fetched it.

**Validation.** `getCurrentPermissions` checks the body at runtime (an object with a boolean `isAdminPortalEligible` and string arrays `permissions` and `roles`; additional properties are kept). Anything else is a `502 invalid_response` `ApiError`, which the BFF returns as a problem and the shell treats as an unavailable read, never as data or as ineligibility.

**Revoked sessions.** The backend answers a valid token whose session was revoked or ended (logout elsewhere, administrative lock, session revocation) with `403 session_inactive`. The admin `sessionFetch` treats only that code as a session failure (`isSessionRevocation`), on the first response or on the one replay after a refresh: it ends the session once through the shared termination workflow (no refresh, because the refresh token belongs to the same session) and returns to sign-in with `returnTo`. Any other `403` is a permission answer and never refreshes, retries or signs out. Privileged admin writes are still never replayed after a refresh.

**Diagnostics.** The permissions BFF route writes one structured JSON line per unexpected failure (`lib/bff-diagnostics.ts`: operation, status, code, request/flow/trace ids, category). Expected session answers (`401`, `403 session_inactive`) are not logged, and no token, header, cookie or body is. This is a log line, not telemetry: the portal has no observability pipeline yet.

**Role catalogue coupling.** Admission reads role names from the JWT because the backend issues no admission or eligibility claim: its access token carries `sub`, `sid`, `jti`, `email`, `stakeholder_id` and one `role` claim per role. `ADMIN_PORTAL_ROLES` in `lib/admin-admission.ts` is therefore the portal's only copy of `ApplicationRoles.All`, and must change when the backend's administrative role catalogue changes. The backend's `isAdminPortalEligible` uses the same rule (any role in `ApplicationRoles.All`) and is consumed in the shell as described above. Calling `me/permissions` from the proxy on every navigation would remove the list but add a backend round trip to every page load, so it is not done. The planned migration is a backend-issued eligibility claim (for example `admin_portal_eligible`), read at sign-in, proxy validation and refresh in place of the role list; that needs a backend contract change first.

## Extension points

- Keep browser-initiated refresh and logout calls behind the existing same-origin session Route Handlers. Server route guards may use the handwritten server client directly; neither path exposes token material to browser JavaScript.
- Keep new public portal pages outside the proxy matcher or add an explicit public-path decision before rendering them.
- Derive permission-based presentation from backend-authoritative session data when that contract is available, while continuing to enforce every privileged operation in the backend.

---

[Previous: Query and form infrastructure](08-query-and-form-infrastructure.md) · [Architecture index](README.md) · [Next: CI/CD and deployment](10-ci-cd-and-deployment.md)
