---
type: infrastructure
title: TanStack Query Integration
description:
  Ownership of reusable query keys, options, hooks, retries, cancellation, and
  invalidation
resource: okf://knowledge/infrastructure/react-query
tags: [constraint, infrastructure, react-query, caching]
governance: constraint
code_refs: [packages/api-react/**]
sources:
  - kind: file
    path: packages/api-react/src/query-client/create-query-client.ts
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

`packages/api-react` adapts `api-client` domain clients to TanStack Query. It
owns stable keys, query/mutation options, reusable hooks, query-client defaults,
retry policy, and reusable invalidation.

- Queries forward TanStack's `AbortSignal` to API operations.
- Retryable query options are restricted to declared GET operations. Queries
  retry at most twice with exponential delay, and do not retry cancellations or
  API failures below 500.
- Cursor-paginated GET operations use `getInfiniteQueryOptions` (the same
  GET-only runtime guard as `getQueryOptions`, wrapping TanStack's
  `infiniteQueryOptions`) and are consumed with `useInfiniteQuery`; see login
  activity in the authentication domain for the reference shape.
- Customer data scoped by a billing owner nests under an owner key segment
  (see subscriptions) so different billing contexts never share cache entries.
- Session-scoped authorization reads declare their freshness explicitly:
  `currentPermissionsQueryOptions` keeps the 30s stale time (freshness only;
  it schedules nothing), polls every 60s only while the tab is visible
  (`refetchIntervalInBackground: false`), revalidates stale data on focus and
  reconnect, and is invalidated through `invalidateCurrentPermissions` after
  browser session refresh and admin role assign/remove. Only the admin shell
  observes it (each observer runs its own poll timer); it passes
  `enabled: false` once the session terminates. Polling bounds navigation lag
  for a visible tab, not revocation; the backend authorizes every request.
  Keep one shared key so consumers dedupe.
- Status polling uses TanStack `refetchInterval` driven by backend flags plus a
  client-side bound, not custom timers; stop polling after a failed read.
- Mutations do not retry by default. Mutations carrying one-time secrets
  (two-factor setup/proof, password-reset codes and passwords) set
  `gcTime: 0`; password-reset options also pin `retry: false`. Domain mutation options may invalidate or
  clear well-defined shared caches (for example profile updates and logout).
- `ApiProvider` supplies the API client and query client to applications.

This package must not own backend URLs, HTTP/error transport, cookies/tokens,
navigation, toasts, forms, app redirects, application view models, or
feature-specific UX. Those are owned by `api-client` or the composing
application. Add a reusable mutation here; keep its submit workflow and
success/error presentation in the app.
