import {
  adminSubscriptionPlanLimits as limits,
  type AdminSubscriptionPlanPrice,
  type CreateAdminSubscriptionPlanRequest,
  type UpdateAdminSubscriptionPlanRequest,
} from "@template/api-client/admin-subscription-plans";
import { moneyAmountToInput, parseMoneyInput } from "@template/forms";
import { formatMoney } from "@template/ui-core";
import { z } from "zod";
import type { StatusPresentation } from "../admin-billing-shared/billing-model";

/*
 * Admin plan management view model (ADM-PLANS: table + editor drawer),
 * backed by `api/v1/admin/subscription-plans` (CAF-FE-014).
 *
 * Prices are actual decimal amounts of the plan's single currency (NGN
 * 1,500.50 is `1500.50`, never minor units). Typed amounts are parsed
 * exactly with `parseMoneyInput` (no floating point, no rounding) against
 * the currency directory's authoritative `decimalPlaces` when it is known;
 * more decimal places are rejected, never rounded, and zero is a valid
 * price. Client validation mirrors the backend's limits for early feedback;
 * the backend stays authoritative.
 */

export type AdminPlan = Readonly<{
  id: string;
  /** Immutable after creation. */
  code: string;
  name: string;
  description: string | null;
  currencyId: string;
  currencyCode: string;
  /** One price per offered interval, as actual currency amounts. */
  prices: readonly AdminSubscriptionPlanPrice[];
  features: readonly string[];
  isActive: boolean;
  /** `null` when the source does not report a count (never shown as 0). */
  subscriberCount: number | null;
}>;

export const PLAN_INTERVALS = ["Monthly", "Yearly"] as const;
export type PlanInterval = (typeof PLAN_INTERVALS)[number];

export const PLAN_NAME_MAX_LENGTH = limits.nameMaxLength;
export const PLAN_CODE_MAX_LENGTH = limits.codeMaxLength;
export const PLAN_DESCRIPTION_MAX_LENGTH = limits.descriptionMaxLength;
export const PLAN_FEATURE_MAX_LENGTH = limits.featureMaxLength;
export const PLAN_FEATURES_MAX = limits.maxFeatures;
export const PLAN_REASON_MAX_LENGTH = limits.reasonMaxLength;

export function describePlanStatus(isActive: boolean): StatusPresentation {
  return isActive
    ? { label: "Active", tone: "success" }
    : { label: "Inactive", tone: "neutral" };
}

const cadence: Record<string, string> = { Monthly: "month", Yearly: "year" };

/** "NGN 15,000.00 / month", one line per offered interval. */
export function planPriceLines(plan: AdminPlan): string[] {
  return plan.prices.map(
    (price) =>
      `${formatMoney(price.price, plan.currencyCode)} / ${
        cadence[price.billingInterval] ?? price.billingInterval.toLowerCase()
      }`,
  );
}

/** Intervals the plan offers today; an update must keep every one of them. */
export function offeredIntervals(plan: AdminPlan): PlanInterval[] {
  return PLAN_INTERVALS.filter((interval) =>
    plan.prices.some((price) => price.billingInterval === interval),
  );
}

/* ------------------------------------------------------------------------ */
/* Editor form                                                               */
/* ------------------------------------------------------------------------ */

export type PlanEditorMode = "create" | "edit";

export type PlanFormValues = {
  name: string;
  code: string;
  description: string;
  currencyId: string;
  /** Amount text as typed; empty means the interval is not offered. */
  monthlyPrice: string;
  yearlyPrice: string;
  features: { value: string }[];
  /** Only sent on creation; activation is its own action afterwards. */
  isActive: boolean;
};

export const PRICE_FIELD = {
  Monthly: "monthlyPrice",
  Yearly: "yearlyPrice",
} as const satisfies Record<PlanInterval, keyof PlanFormValues>;

export type PlanFormContext = Readonly<{
  mode: PlanEditorMode;
  /** Currency code for a currency id (from the plans' own currencies). */
  currencyCodeFor: (currencyId: string) => string | undefined;
  /**
   * The currency directory's authoritative `decimalPlaces` for a currency
   * id: a number when known, `null` when the backend has no precision for
   * it (prices are then rejected), `undefined` when the directory is not
   * available (`Intl`'s ISO 4217 precision is used; the backend still
   * validates).
   */
  decimalPlacesFor?: (currencyId: string) => number | null | undefined;
  /** Edit mode: intervals the plan already offers. */
  requiredIntervals?: readonly PlanInterval[];
}>;

const PRICE_MESSAGES: Record<string, (places?: number) => string> = {
  grouping: () => "Group thousands in threes, for example 15,000.",
  invalidFormat: () => "Enter an amount such as 15000 or 15,000.50.",
  negative: () => "Prices can't be negative.",
  precision: (places) =>
    places === 0
      ? "Enter a whole amount."
      : `Enter an amount with up to ${places} decimal places.`,
  tooLarge: () => "That amount is too large.",
  unsupportedCurrency: () =>
    "This currency's precision is unknown, so prices can't be entered.",
};

export function planFormSchema(context: PlanFormContext) {
  return z
    .object({
      code: z.string(),
      currencyId: z.string(),
      description: z
        .string()
        .max(
          PLAN_DESCRIPTION_MAX_LENGTH,
          `Use ${PLAN_DESCRIPTION_MAX_LENGTH} characters or fewer.`,
        ),
      features: z
        .array(
          z.object({
            value: z
              .string()
              .trim()
              .min(1, "Fill in or remove this feature.")
              .max(
                PLAN_FEATURE_MAX_LENGTH,
                `Keep each feature to ${PLAN_FEATURE_MAX_LENGTH} characters or fewer.`,
              ),
          }),
        )
        .max(PLAN_FEATURES_MAX, `Use ${PLAN_FEATURES_MAX} features or fewer.`),
      isActive: z.boolean(),
      monthlyPrice: z.string(),
      name: z
        .string()
        .trim()
        .min(1, "Enter a plan name.")
        .max(
          PLAN_NAME_MAX_LENGTH,
          `Use ${PLAN_NAME_MAX_LENGTH} characters or fewer.`,
        ),
      yearlyPrice: z.string(),
    })
    .superRefine((values, ctx) => {
      if (context.mode === "create") {
        const code = values.code.trim();
        if (!code) {
          ctx.addIssue({
            code: "custom",
            message: "Enter a plan code.",
            path: ["code"],
          });
        } else if (code.length > PLAN_CODE_MAX_LENGTH) {
          ctx.addIssue({
            code: "custom",
            message: `Use ${PLAN_CODE_MAX_LENGTH} characters or fewer.`,
            path: ["code"],
          });
        } else if (!limits.codePattern.test(code)) {
          ctx.addIssue({
            code: "custom",
            message: "Use letters, digits, hyphens or underscores only.",
            path: ["code"],
          });
        }
      }
      const currencyCode = context.currencyCodeFor(values.currencyId);
      if (!currencyCode) {
        ctx.addIssue({
          code: "custom",
          message: "Choose a currency.",
          path: ["currencyId"],
        });
        return;
      }
      let offered = 0;
      for (const interval of PLAN_INTERVALS) {
        const field = PRICE_FIELD[interval];
        const text = values[field].trim();
        if (!text) {
          if (context.requiredIntervals?.includes(interval)) {
            ctx.addIssue({
              code: "custom",
              message: `This plan already offers ${interval.toLowerCase()} billing, so it needs a price.`,
              path: [field],
            });
          }
          continue;
        }
        offered += 1;
        const parsed = parseMoneyInput(text, currencyCode, {
          decimalPlaces: context.decimalPlacesFor?.(values.currencyId),
        });
        if (!parsed.ok) {
          ctx.addIssue({
            code: "custom",
            message: (
              PRICE_MESSAGES[parsed.reason] ?? PRICE_MESSAGES.invalidFormat!
            )(parsed.decimalPlaces),
            path: [field],
          });
        }
      }
      if (offered === 0) {
        ctx.addIssue({
          code: "custom",
          message: "Enter at least one price.",
          path: [PRICE_FIELD.Monthly],
        });
      }
    });
}

/**
 * Form values for an existing plan (its exact actual prices, unscaled:
 * 1500.5 is "1500.50") or a new one.
 */
export function planFormDefaults(
  plan: AdminPlan | undefined,
  defaultCurrencyId = "",
  decimalPlaces?: number | null,
): PlanFormValues {
  if (!plan) {
    return {
      code: "",
      currencyId: defaultCurrencyId,
      description: "",
      features: [],
      isActive: true,
      monthlyPrice: "",
      name: "",
      yearlyPrice: "",
    };
  }
  const price = (interval: PlanInterval) => {
    const match = plan.prices.find((p) => p.billingInterval === interval);
    return match
      ? (moneyAmountToInput(match.price, plan.currencyCode, {
          decimalPlaces,
        }) ?? "")
      : "";
  };
  return {
    code: plan.code,
    currencyId: plan.currencyId,
    description: plan.description ?? "",
    features: plan.features.map((value) => ({ value })),
    isActive: plan.isActive,
    monthlyPrice: price("Monthly"),
    name: plan.name,
    yearlyPrice: price("Yearly"),
  };
}

export type PlanIntent =
  | Readonly<{ type: "create"; request: CreateAdminSubscriptionPlanRequest }>
  | Readonly<{
      type: "update";
      planId: string;
      request: UpdateAdminSubscriptionPlanRequest;
    }>;

/**
 * The request for validated values. Each price is the exact typed amount as
 * a JSON number (1,500.50 is sent as `1500.5`, never rescaled); an amount a
 * JSON number cannot carry exactly is rejected by parsing. An empty
 * description or feature list is omitted (the backend clears it).
 */
export function planIntentFromValues(
  values: PlanFormValues,
  context: PlanFormContext & Readonly<{ planId?: string }>,
): PlanIntent | null {
  const currencyCode = context.currencyCodeFor(values.currencyId);
  if (!currencyCode) return null;
  const prices: CreateAdminSubscriptionPlanRequest["prices"] = [];
  for (const interval of PLAN_INTERVALS) {
    const text = values[PRICE_FIELD[interval]].trim();
    if (!text) continue;
    const parsed = parseMoneyInput(text, currencyCode, {
      decimalPlaces: context.decimalPlacesFor?.(values.currencyId),
    });
    if (!parsed.ok) return null;
    prices.push({ billingInterval: interval, price: parsed.value });
  }
  const description = values.description.trim();
  const features = values.features.map((feature) => feature.value.trim());
  const content = {
    name: values.name.trim(),
    prices,
    ...(description ? { description } : {}),
    ...(features.length > 0 ? { features } : {}),
  };
  if (context.mode === "edit") {
    if (!context.planId) return null;
    return { planId: context.planId, request: content, type: "update" };
  }
  return {
    request: {
      ...content,
      code: values.code.trim(),
      currencyId: values.currencyId,
      isActive: values.isActive,
    },
    type: "create",
  };
}

/**
 * Backend field names (as normalized by `applyBackendValidation`) for the
 * request that was sent, so `Prices[1].Price` lands on the right input.
 */
export function planBackendAliases(
  intent: PlanIntent,
): Record<string, keyof PlanFormValues | `features.${number}.value`> {
  const aliases: Record<
    string,
    keyof PlanFormValues | `features.${number}.value`
  > = {};
  intent.request.prices.forEach((price, index) => {
    const field = PRICE_FIELD[price.billingInterval];
    aliases[`Prices[${index}]`] = field;
    aliases[`Prices[${index}].Price`] = field;
    aliases[`Prices[${index}].BillingInterval`] = field;
  });
  intent.request.features?.forEach((_feature, index) => {
    aliases[`Features[${index}]`] = `features.${index}.value`;
  });
  return aliases;
}

/* ------------------------------------------------------------------------ */
/* Activation                                                                */
/* ------------------------------------------------------------------------ */

export type PlanActivationIntent = Readonly<{
  plan: AdminPlan;
  isActive: boolean;
}>;

export function planActivationCopy({ isActive, plan }: PlanActivationIntent) {
  return isActive
    ? {
        confirmLabel: "Activate plan",
        description:
          "Customers will be able to buy this plan again and admins can allocate it.",
        title: `Activate ${plan.name}`,
        tone: "primary" as const,
      }
    : {
        confirmLabel: "Deactivate plan",
        description:
          "New purchases and allocations stop. Existing subscriptions and their history are kept; plans are never deleted.",
        title: `Deactivate ${plan.name}`,
        tone: "danger" as const,
      };
}
