import "server-only";

import {
  adminPlanBillingIntervals,
  adminSubscriptionPlanLimits as limits,
  type AdminPlanBillingInterval,
  type AdminSubscriptionPlanPriceRequest,
  type CreateAdminSubscriptionPlanRequest,
  type SetAdminSubscriptionPlanActivationRequest,
  type UpdateAdminSubscriptionPlanRequest,
} from "@template/api-client/admin-subscription-plans";
import { normalizeMoneyAmount } from "@template/ui-core";
import { isGuid } from "@/lib/admin-step-up";

/** ISO 4217 defines no currency with more than four decimal places. */
const MAX_PRICE_DECIMAL_PLACES = 4;
/** Any decimal with up to 15 significant digits round-trips through a double. */
const MAX_EXACT_SIGNIFICANT_DIGITS = 15;

/*
 * Allowlisted request shapes for the plan BFF routes. Only documented fields
 * are forwarded and each is type-checked; the backend remains authoritative
 * for business validation (lengths, uniqueness, interval rules, currency
 * precision) and its validation problems pass through. Prices are actual
 * decimal currency amounts (NGN 1,500.50 is `1500.50`), never minor units.
 * The parsed object is both the body sent upstream and the body bound into
 * the step-up proof, so they are identical.
 */

export type Parsed<T> =
  Readonly<{ ok: true; value: T }> | Readonly<{ ok: false; title: string }>;

const fail = (title: string) => ({ ok: false, title }) as const;

const optionalString = (value: unknown): string | undefined | null =>
  value === undefined || value === null
    ? undefined
    : typeof value === "string"
      ? value
      : null;

function readReason(value: unknown): string | undefined | null {
  const reason = optionalString(value);
  if (reason === null) return null;
  const trimmed = reason?.trim();
  if (!trimmed) return undefined;
  return trimmed.length <= limits.reasonMaxLength ? trimmed : null;
}

function readPrices(
  value: unknown,
): AdminSubscriptionPlanPriceRequest[] | null {
  if (!Array.isArray(value) || value.length === 0) return null;
  const prices: AdminSubscriptionPlanPriceRequest[] = [];
  for (const item of value) {
    if (!item || typeof item !== "object") return null;
    const { billingInterval, price } = item as Record<string, unknown>;
    if (
      !adminPlanBillingIntervals.includes(
        billingInterval as AdminPlanBillingInterval,
      ) ||
      !isSerializablePrice(price)
    ) {
      return null;
    }
    prices.push({
      billingInterval: billingInterval as AdminPlanBillingInterval,
      price,
    });
  }
  return prices;
}

/**
 * A finite, non-negative JSON number with at most 15 significant digits (so
 * the decimal the browser typed survives a binary double exactly) and no
 * more than the four decimal places ISO 4217 allows any currency. The plan currency's own `decimalPlaces` is checked
 * by the backend, which rejects (never rounds) excess precision.
 */
function isSerializablePrice(price: unknown): price is number {
  if (typeof price !== "number" || !Number.isFinite(price) || price < 0) {
    return false;
  }
  const decimal = normalizeMoneyAmount(price);
  if (decimal === undefined) return false;
  const significant = decimal.replace(".", "").replace(/^0+/, "");
  return (
    significant.length <= MAX_EXACT_SIGNIFICANT_DIGITS &&
    (decimal.split(".")[1]?.length ?? 0) <= MAX_PRICE_DECIMAL_PLACES
  );
}

function readFeatures(value: unknown): string[] | undefined | null {
  if (value === undefined || value === null) return undefined;
  if (!Array.isArray(value) || value.some((item) => typeof item !== "string"))
    return null;
  return value as string[];
}

type PlanContent = Pick<
  UpdateAdminSubscriptionPlanRequest,
  "description" | "features" | "name" | "prices" | "reason"
>;

function readPlanContent(body: Record<string, unknown>): Parsed<PlanContent> {
  if (typeof body.name !== "string") return fail("A plan name is required.");
  const prices = readPrices(body.prices);
  if (!prices)
    return fail(
      "Prices must be non-negative currency amounts for Monthly or Yearly.",
    );
  const description = optionalString(body.description);
  if (description === null) return fail("Invalid description.");
  const features = readFeatures(body.features);
  if (features === null) return fail("Invalid features.");
  const reason = readReason(body.reason);
  if (reason === null) return fail("Invalid reason.");
  return {
    ok: true,
    value: {
      name: body.name,
      prices,
      ...(description !== undefined ? { description } : {}),
      ...(features !== undefined ? { features } : {}),
      ...(reason !== undefined ? { reason } : {}),
    },
  };
}

export function parseCreatePlanRequest(
  body: Record<string, unknown>,
): Parsed<CreateAdminSubscriptionPlanRequest> {
  if (typeof body.code !== "string") return fail("A plan code is required.");
  if (!isGuid(body.currencyId)) return fail("A currency is required.");
  if (typeof body.isActive !== "boolean") return fail("Invalid activation.");
  const content = readPlanContent(body);
  if (!content.ok) return content;
  const { name, prices, ...rest } = content.value;
  return {
    ok: true,
    value: {
      code: body.code,
      currencyId: body.currencyId,
      isActive: body.isActive,
      name,
      prices,
      ...rest,
    },
  };
}

export function parseUpdatePlanRequest(
  body: Record<string, unknown>,
): Parsed<UpdateAdminSubscriptionPlanRequest> {
  return readPlanContent(body);
}

export function parsePlanActivationRequest(
  body: Record<string, unknown>,
): Parsed<SetAdminSubscriptionPlanActivationRequest> {
  if (typeof body.isActive !== "boolean") return fail("Invalid activation.");
  const reason = readReason(body.reason);
  if (reason === null) return fail("Invalid reason.");
  return {
    ok: true,
    value: {
      isActive: body.isActive,
      ...(reason !== undefined ? { reason } : {}),
    },
  };
}
