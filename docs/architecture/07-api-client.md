# Handwritten API client and React integration

[Architecture index](README.md) · [Documentation index](../README.md)

Epic 6 implements two reusable packages. `@template/api-client` owns the HTTP boundary and handwritten backend contract; `@template/api-react` owns optional TanStack Query integration. Neither package contains generated code, feature-specific workflows, navigation, forms, or notifications.

The checked-in [`backendprojecttemplatewebapi.json`](../../backendprojecttemplatewebapi.json) and the Web API running at `http://localhost:8080/` are authoritative contract references. Developers inspect the OpenAPI document when implementing supported operations; it is never used to generate or overwrite TypeScript.

## Contents

- [Dependency direction and ownership](#dependency-direction-and-ownership)
- [Client and transport](#client-and-transport)
- [Error consumption](#error-consumption)
- [React Query usage](#react-query-usage)
- [Adding, updating, or removing an operation](#adding-updating-or-removing-an-operation)
- [Server and browser boundaries](#server-and-browser-boundaries)

## Dependency direction and ownership

```mermaid
flowchart LR
  OpenAPI[OpenAPI contract] -. reviewed for supported operations .-> Client[packages/api-client]
  Client --> Transport[Fetch transport and ApiError]
  React[packages/api-react] --> Client
  Apps[apps/*] --> React
  Apps --> Client
```

`packages/api-client` owns base-URL configuration, Fetch execution, JSON and multipart serialization, query/path encoding, authentication headers, correlation IDs, cancellation, response parsing, normalized errors, and domain operations. It has no React or TanStack Query dependency. Domain clients group operations for authentication, payments, profiles, providers, reference data, and subscriptions. Authentication includes email-existence checks, registration, email confirmation, confirmation-code requests, authenticated password changes, and the handwritten Google flow-start, credential-authentication, account-link, and registration operations. Google wire contracts retain the backend's opaque `flowToken` and stable `outcome` discriminator, while the User Portal BFF prevents either the flow token or returned application tokens from crossing into browser JavaScript. Registration and code-request responses retain the backend `retryAtUtc` value so applications can enforce the server-defined resend cooldown. Because successful email confirmation now returns session tokens, applications invoke that operation only from a server-side BFF boundary; `@template/api-react` does not expose a browser confirmation mutation. Password changes also cross an app-owned BFF Route Handler so current and new passwords are sent with the HttpOnly-authenticated server request and are never placed in query data. Subscription purchases take a caller-owned idempotency key that the operation sends as the `Idempotency-Key` header; see [Subscriptions and billing](./11-subscriptions-and-billing.md). Inbound webhook endpoints are deliberately excluded because they are server-to-server callbacks, not browser operations.

`packages/api-react` owns reusable hierarchical keys, query and mutation options, signal propagation, cache lifetimes, invalidation, a client/query provider, and convenience hooks. Applications may import `@template/api-client` directly from Server Components, Server Actions, Route Handlers, scripts, or tests. They use query options for prefetching/hydration and hooks for interactive Client Components. The User Portal dashboard uses the request-scoped server client for `profiles.getProfile()` so its HttpOnly access token remains server-side; `currentProfileQueryOptions` and `useCurrentProfile` remain available for interactive same-origin compositions. Applications still own product workflows, form mapping, optimistic UI decisions, messages, toasts, and navigation.

## Client and transport

```ts
import { createApiClient } from "@template/api-client";

const api = createApiClient({
  baseUrl: "https://api.example.com",
  credentials: "include",
  getAccessToken: () => accessToken,
});

const countries = await api.referenceData.getCountries({ signal });
```

The aggregate client exposes `authentication`, `payments`, `profiles`, `providers`, `referenceData`, and `subscriptions`, plus the injected transport. Consumers needing one domain can import its interface and factory from a controlled subpath such as `@template/api-client/payments`. Low-level consumers can import `ApiTransport`, `ApiRequestOptions`, and `createFetchApiTransport` from `@template/api-client/transport`.

The default transport supports GET, POST, PUT, PATCH, DELETE, native `FormData`, caller headers, cookies, bearer tokens, generated or propagated correlation IDs, `AbortSignal`, timeouts, empty responses, and safe parsing. It does not redirect or retry on its own. Browser applications can opt into `createRefreshCoordinatedFetch` and supply their own refresh, session-expiry, and request-eligibility callbacks. Dashboard BFF applications can use `createBffSessionFetch` to build those callbacks from explicit session, authentication, and sign-in paths plus injected browser dependencies.

The compatible backend requires `X-Tenant-Id` on every request. Each application adds it through the API client's `defaultHeaders` option instead of repeating it in domain operations. Server clients and route guards read `TENANT_ID`; browser clients read `NEXT_PUBLIC_TENANT_ID`. Both values are validated as UUIDs by `@template/config` and default to `1203d9d1-2a6b-48ef-9cc1-e561a23aff72`. Deployments can override them together when they target another tenant.

Transport responsibilities are split under `packages/api-client/src/transport`:

- `fetch-api-transport.ts` orchestrates each request and exposes the HTTP methods.
- `build-request.ts` builds URLs, headers, authentication, correlation metadata, and bodies.
- `parse-response.ts` handles JSON, text, empty, and unreadable responses.
- `normalize-api-error.ts` maps backend and HTTP failures into `ApiError`.
- `request-cancellation.ts` composes caller cancellation with configured timeouts.

`src/client/request.ts` is only a compatibility export for existing consumers; new transport behaviour belongs in the focused transport modules.

## Error consumption

Every transport failure becomes `ApiError`. `kind` distinguishes cancellation, timeout, network failures, validation, authorization, missing resources, conflicts, rate limiting, server failures, and unreadable responses. Backend errors are RFC 9457 problems (`application/problem+json`): the error retains status, title, safe message, the stable `code`, `correlationId` (the backend request id, also written to audit rows), `flowId` (also the `X-Flow-Id` response header), the optional 32-hex W3C `traceId`, validation errors (`errors` on `validation_failed`), `Retry-After`, selected response metadata, and a cause without exposing it as user-facing text.

BFF Route Handlers return the same shape. `apiRouteError` re-serializes a failed backend call (allow-listed members only, ids copied only when they have a safe shape, the generic code filled in when the backend sent none, `500 internal_error` for a non-`ApiError`, `503 service_unavailable` when no response arrived); `invalidRequestProblem`, `bffProblem` and `notFoundProblem` cover the BFF's own rejections. The builders live in `@template/api-client` (`problemFromError`, `createApiProblem`, `createValidationProblem`).

A journey that spans several requests (checkout, onboarding, MFA) can pass `flowId` as an operation option; the transport sends it as `X-Flow-Id` only when it matches the backend's rule (at most 128 characters of `A-Z a-z 0-9 . _ : -`), and BFF server clients forward a valid incoming `X-Flow-Id`.

Features should branch on `code` with a fallback on `status`/`kind` (codes are additive), map `validationErrors` to known fields and retain unknown keys as general errors, and never parse `title`, `detail` or validation messages. They should display fixed copy or `safeMessage` by default and show `correlationId` (and `traceId` when present) in support-facing error UI. Browser session refresh treats only a 401 with `authentication_required`, `invalid_access_token` or no code as an expired session; other coded 401s are domain answers. The client never opens a toast or couples errors to a form library.

## React Query usage

```tsx
const options = walletTransactionsQueryOptions(api.payments, { Limit: 25 });
await queryClient.prefetchQuery(options);

function Wallet() {
  const result = useWalletTransactions({ Limit: 25 });
  // Application code chooses loading, error, and presentation behaviour.
}
```

Wrap Client Component subtrees with `ApiProvider`, or consume exported options directly for prefetching and hydration. Query functions pass TanStack Query's signal to the client. Reference data has a long stale time; wallet data uses the shared default. Payment, profile, and provider mutations invalidate related key hierarchies. Authentication mutations do not own navigation or notifications, and logout clears cached server state after either success or failure when given a `QueryClient`. Applications can access that provider-owned client through `useApiQueryClient` for app-specific workflows such as portal logout.

## Adding, updating, or removing an operation

1. Run the compatible backend and execute `pnpm sync:openapi`, or set `BACKEND_OPENAPI_URL` to another approved controlled source.
2. Review the OpenAPI changes that affect operations consumed by the applications.
3. Update the domain request/response contracts, operation metadata, domain client method, and HTTP-boundary tests together.
4. Update query keys/options/hooks only if caching, invalidation, pagination, or React consumption changed.
5. For removal, first remove consumers, then the React integration, operation/client method, and contracts no longer shared.
6. Run `pnpm lint`, `pnpm typecheck`, `pnpm test`, and `pnpm build`.

CI deliberately does not require the frontend to implement or register every backend endpoint. It validates implemented behavior through transport and operation tests, React Query tests, application tests, type checking, linting, and production builds.

## Server and browser boundaries

The `@template/api-client/server` entrypoint is marked `server-only`; the browser entrypoint cannot read private environment variables, cookies, or tokens. Dashboard Route Handlers keep backend tokens in portal-specific HttpOnly cookies and use request-scoped server clients. This is a narrow BFF boundary, not a catch-all proxy. Public CORS-approved calls may use the browser client. The tenant identifier is routing context rather than a credential, so the browser-safe copy is intentionally public.

The browser entrypoint exports two procedural factories. `createRefreshCoordinatedFetch` owns one active refresh, one retry per failed request, the session version used by late 401 responses, one active session expiration, and the termination flag that takes precedence over refresh (no refresh or replay once termination begins). `createBffSessionFetch` supplies the shared same-origin BFF mechanics: refresh and best-effort logout calls, authentication-route exclusions, and safe sign-in destinations. It receives every route and browser dependency explicitly and does not read application configuration. `createRefreshCoordinator` and `createBffSession` return the same transport together with its termination handle (`beginTermination`, `isTerminating`, `resume`); with the optional `onSessionExpired` callback an application runs its own termination workflow instead of the default logout and redirect (the Admin Portal does).

The browser entrypoint also exports the WebAuthn helpers used by passkey workflows (`webauthn.ts`). They convert the backend's WebAuthn JSON options (base64url challenge, user ID, and allowed/excluded credential IDs) into native `navigator.credentials.create()`/`get()` options, serialize the resulting `PublicKeyCredential` back into the WebAuthn registration or assertion JSON shape, check secure-context support, and classify native `DOMException` failures into stable reasons such as `cancelled` and `credential_exists`. They perform no cryptography and no verification: the backend validates every challenge, origin, and signature. The matching wire types live with the other authentication contracts, and the passkey operations (registration options/completion, authentication options/completion, list, rename, remove) are ordinary handwritten operations on the authentication client.

The authentication entrypoint also exports framework-independent route-session helpers. `resolveRouteSession` accepts application-owned access validation and refresh callbacks, `hasActiveAccessToken` performs structural and time-window checks, `createSessionRefreshCoordinator` shares a rotating refresh operation between concurrent guards, and `createSignInRedirectUrl` builds a same-origin login redirect with the intended path and query. Each dashboard `proxy.ts` supplies its own cookie names, backend client, sign-in path, and Admin admission policy. The helpers do not read cookies, environment variables, or Next.js request state.

Each dashboard app keeps its authentication prefix, session path, sign-in path, and default browser bindings in `src/lib/session-fetch.ts`. That small app-owned wrapper is also the test boundary for injected Fetch, location, and redirect implementations. The Public Portal has no authenticated BFF session workflow and does not use either factory.

Public package exports are the supported extension points. Consumers must not import package internals or construct backend URLs in application features.

---

[Previous: Shared configuration](06-shared-configuration.md) · [Architecture index](README.md) · [Next: Query and form infrastructure](08-query-and-form-infrastructure.md)
