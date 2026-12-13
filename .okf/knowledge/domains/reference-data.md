---
type: domain
title: Reference Data Domain
description:
  Country, language and currency lookups as reusable API/query infrastructure
  and their consumers
resource: okf://knowledge/domains/reference-data
tags: [context, domain, reference-data, countries, languages, currencies]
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

Reference data consists of country, supported-language and currency catalogues.
The handwritten client owns all three wire contracts and GET operations;
`api-react` owns stable keys, query options and hooks (`useCountries`,
`useLanguages`, `useCurrencies`) with shared cancellation/retry policy.

The currency directory lists every recognized currency, including deactivated
ones (`isActive` is the catalog flag, not payment eligibility), with an
authoritative `decimalPlaces` that is `null` when unknown; it is precision
only (amounts are already actual currency values) and is never guessed. It must be read through an authenticated BFF route (the Admin Portal
has `/api/v1/reference-data/currencies`). Subscription analytics uses it for
currency options and display precision; admin plan editing uses it to
validate price precision.

The country endpoint returns enabled countries only; it does not carry country
activation or currency associations, and calling codes and flag images can be
unavailable. Languages expose code, name and native name only. The User Portal
registration flow consumes countries to populate its searchable country field
and owns loading/error UX and retry timing.

The Admin Portal exposes all three catalogues through authenticated same-origin
BFF routes and a live read-only `/reference-data` composition. That composition
queries only the selected tab and performs URL-backed search and pagination
client-side because the endpoints return complete arrays. Preview fixtures stay
isolated from the production route. No management workflow exists; do not
document or centralize speculative CRUD architecture.
