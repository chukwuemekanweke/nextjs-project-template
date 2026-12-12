---
type: domain
title: Reference Data Domain
description: Country and currency lookups as reusable API/query infrastructure
  and their consumers
resource: okf://knowledge/domains/reference-data
tags: [context, domain, reference-data, countries, currencies]
governance: context
code_refs:
  [
    packages/api-client/src/reference-data/**,
    packages/api-react/src/reference-data/**,
    apps/user-portal/src/app/register/**,
    apps/admin-portal/src/app/api/v1/reference-data/**,
  ]
sources:
  - kind: file
    path: packages/api-react/src/reference-data/reference-data.queries.ts
generated: { at: "2026-09-24T00:00:00Z", by: human }
status: stable
---

Reference data consists of country lookup (anonymous) and the currency
directory (`GET /api/v1/reference-data/currencies`, any signed-in user with an
active session). The handwritten client owns both wire contracts and GET
operations; `api-react` owns stable keys, query options and hooks
(`useCountries`, `useCurrencies`) with shared cancellation/retry policy.

The currency directory lists every recognized currency, including deactivated
ones (`isActive` is the catalog flag, not payment eligibility), with an
authoritative `decimalPlaces` that is `null` when unknown; it is precision
only (amounts are already actual currency values) and is never guessed. It must be read through an authenticated BFF route (the Admin Portal
has `/api/v1/reference-data/currencies`). Subscription analytics uses it for
currency options and display precision; admin plan editing uses it to
validate price precision.

The User Portal registration flow consumes countries to populate its searchable
country field and owns loading/error UX and retry timing. The Admin Portal
contains navigation placeholders for future reference-data administration, but
no management workflow is implemented; do not document or centralize a
speculative CRUD architecture. Add new durable reference-data operations beside
countries when the backend contract exists, then add reusable queries only as
needed.
