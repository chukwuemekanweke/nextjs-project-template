# Admin payment transactions

[Architecture index](README.md) · [Documentation index](../README.md)

CAF-FE-012 publishes the read-only administrative payment inventory at
`/payments` and `/payments/[paymentId]`. The browser uses same-origin BFF
routes; only the server client forwards the authenticated administrator
session to the backend.

The wire contract was verified against backend revision
`50834bb68381359faeabb1d2fc5f4b34d474491f`.

## Contract

- `GET /api/v1/admin/payments` is protected by `payments.read`, uses stable
  descending `(CreatedAtUtc, TransactionId)` ordering, and returns an opaque
  `nextCursor`. The UI appends pages with `getInfiniteQueryOptions`; it never
  derives a numeric cursor, total, or client-side filtered result.
- `GET /api/v1/admin/payments/{id}` returns the current status, bounded webhook
  history, latest reconciliation timestamp, and an independent fulfillment
  outcome. Payment success is never treated as proof of fulfillment.
- `GET /api/v1/payment-providers` supplies authoritative provider IDs and
  labels. There is no general currency directory endpoint; currency filters
  use IDs observed in payment responses and retain a selected deep-link ID
  even when it has not appeared in the loaded page.

The shared inbound URL contract is
`/payments?range=custom&from=YYYY-MM-DD&to=YYYY-MM-DD&providerId=<id>&currencyId=<id>&intent=<wire-enum>&status=<wire-enum>`.
Legacy `provider` and `currency` aliases are read for existing links but all
new links serialize the canonical ID parameter names. Preset and custom dates
are inclusive UTC calendar dates; the backend receives a half-open timestamp
range ending at midnight after the selected final day.

## Money and diagnostics

Backend decimal values are authoritative actual currency amounts (NGN 1,500.50
is `1500.50`). They remain `number | string`, are never rescaled or parsed
through binary floating point, and use the shared `formatMoney` formatter. Null monetary values remain unavailable rather
than becoming zero. Detail rendering allowlists normalized diagnostic codes,
safe failure summaries, webhook names/statuses, and timestamps; raw provider
payloads and credentials are never returned by this contract or rendered.

## Payment analytics (CAF-FE-013)

`/analytics/payments` reads the five reports under `payments.analytics.read`
(backend revision `a4d3274a732e2f2604ae5cb498a7e32954670c0c`):
`GET /api/v1/admin/payments/analytics/{summary|timeline|statuses|providers|intents}`.
One BFF route, `app/api/v1/admin/payments/analytics/[report]/route.ts`,
allowlists the report name and validates every forwarded parameter.

- `From`/`To` are inclusive UTC `DateOnly` days sent unchanged (at most 366
  days, the backend `Payments:Analytics:MaximumRangeDays`). The timeline adds
  an `Interval`. Optional `CurrencyId`, `PaymentProviderId`, `PaymentStatus`
  and `PaymentIntent` are exact backend IDs and wire enums.
- The page URL uses the same parameter names as `/payments` (`range`, `from`,
  `to`, `currencyId`, `providerId`, `intent`, `status`), so status, provider,
  intent and timeline drill-downs open the transactions list with the same
  meaning.
- Amounts are never combined across currencies. The page reports one currency:
  the selected one, otherwise the currency with most transactions in the
  unfiltered summary, and names the others. Currency options come only from
  that summary. The payment analytics picker does not use the currency directory.
- Averages that carry more fraction digits than the currency shows are
  rounded for display only and marked "Rounded". Rates come
  from the backend; a rate with no completed payments reads "not available",
  never 0%.
- Each report loads, fails and reports `403` independently. Errors never fall
  back to sample data.
