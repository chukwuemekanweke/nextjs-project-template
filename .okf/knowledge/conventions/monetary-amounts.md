---
type: convention
title: Monetary Amounts
description:
  First-party money is an actual decimal currency amount; the frontend never
  converts to or from minor units
resource: okf://knowledge/conventions/monetary-amounts
tags: [constraint, convention, money, currency, formatting, forms]
governance: constraint
code_refs:
  [
    packages/ui-core/src/formatting/money.ts,
    packages/forms/src/money-input.ts,
    packages/api-client/src/reference-data/contracts.ts,
    apps/admin-portal/src/components/admin-patterns/admin-metric.ts,
    apps/admin-portal/src/features/admin-analytics-shared/analytics-money.ts,
    apps/admin-portal/src/app/api/v1/admin/subscription-plans/plan-request.ts,
  ]
sources:
  - kind: file
    path: packages/ui-core/src/formatting/money.ts
  - kind: file
    path: packages/forms/src/money-input.ts
generated: { at: "2026-12-12T00:00:00Z", by: human }
status: stable
---

Every first-party backend monetary amount (prices, payments, wallets,
analytics, renewals, allocations, invoices, receipts) is an **actual decimal
currency amount**: NGN 1,500.50 is `1500.50`, never `150050` (backend PR #115,
`numeric(28,9)`). Frontend code must not multiply, divide or otherwise rescale
amounts by currency precision, and must not infer a representation from
whether a value has fraction digits. Converting to a payment provider's lowest
units is a backend adapter concern, never frontend work.

- Wire types stay `number | string` for responses (`decimal` may arrive as
  either; the backend may emit trailing zeros such as `1500.500000000`).
  Request bodies send exact JSON numbers (`amount`, plan `price`).
- The currency directory's `decimalPlaces` (`number | null`) is precision
  only, never a scale. `null` means unknown: show amounts with their own
  digits and reject writes in that currency; never assume 2.
- Display: `formatMoney(amount, currencyCode, { decimalPlaces, locale })`
  from `@template/ui-core` formats decimal strings exactly through `Intl` and
  rounds extra fraction digits (analytics averages, yearly ÷ 12) for display
  only. `normalizeMoneyAmount` gives the canonical decimal string. Admin KPI
  tiles use `moneyMetric`/`compactMoneyMetric`/`formatCompactMoney`.
- Input: `parseMoneyInput` (`@template/forms`) returns `{ amount, value,
decimalPlaces }`: the typed decimal string and its exact JSON number. It
  never rounds (excess precision is `precision`), rejects unknown or `null`
  precision as `unsupportedCurrency`, and rejects amounts with too many
  significant digits for an exact double as `tooLarge`. Pass the backend's
  `decimalPlaces` for monetary writes; `Intl`'s ISO 4217 precision is only a
  fallback while the directory is unavailable. `moneyAmountToInput` gives
  exact editable text for a stored amount; `compareMoneyAmounts` compares
  exactly; `moneyAmountToJsonNumber` checks a value survives serialization.
- BFF write routes re-check finiteness, non-negativity, at most four decimal
  places and at most 15 significant digits; the backend enforces each
  currency's precision and rejects, never rounds.
- Never sum or convert across currencies. Preview fixtures use actual amounts
  with the same economic values the screens showed before.
- Breaking semantic change: this frontend and the backend's monetary
  migration deploy together (see `deployment-runtime`); there is no
  dual-format interpretation.
