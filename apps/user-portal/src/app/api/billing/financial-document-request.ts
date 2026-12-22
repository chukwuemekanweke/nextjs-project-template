import "server-only";

import {
  isCustomerInvoiceDisplayStatus,
  isSubscriptionReceiptSource,
  type CustomerInvoicesListQuery,
  type CustomerReceiptsListQuery,
} from "@template/api-client/financial-documents";
import { resolveBillingOwnerType } from "@/config/billing";
import { invalidRequestProblem } from "@/lib/api-route-error";

export function privateJson(value: unknown): Response {
  return Response.json(value, {
    headers: { "Cache-Control": "no-store, private" },
  });
}

export function privateError(response: Response): Response {
  response.headers.set("Cache-Control", "no-store, private");
  return response;
}

type Parsed<T> = { ok: true; value: T } | { ok: false; response: Response };
const TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const DOCUMENT_ID =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function hasValidCalendarDate(value: string): boolean {
  const calendarDate = value.slice(0, 10);
  const date = new Date(`${calendarDate}T00:00:00Z`);
  return (
    Number.isFinite(date.valueOf()) &&
    date.toISOString().slice(0, 10) === calendarDate
  );
}

export const isDocumentId = (value: string) => DOCUMENT_ID.test(value);

function parseCommon(request: Request) {
  const params = new URL(request.url).searchParams;
  const errors: Record<string, string[]> = {};
  const timestamp = (name: string) => {
    const value = params.get(name)?.trim();
    if (!value) return undefined;
    if (
      !TIMESTAMP.test(value) ||
      !hasValidCalendarDate(value) ||
      !Number.isFinite(Date.parse(value))
    ) {
      errors[name] = [`${name} must be an ISO 8601 timestamp with an offset.`];
      return undefined;
    }
    return value;
  };
  const rawLimit = params.get("Limit")?.trim();
  const limit =
    rawLimit && /^\d{1,3}$/.test(rawLimit) ? Number(rawLimit) : undefined;
  if (rawLimit && (limit === undefined || limit < 1 || limit > 100)) {
    errors.Limit = ["Limit must be between 1 and 100."];
  }
  const issuedFromUtc = timestamp("IssuedFromUtc");
  const issuedToUtc = timestamp("IssuedToUtc");
  if (
    issuedFromUtc &&
    issuedToUtc &&
    Date.parse(issuedToUtc) <= Date.parse(issuedFromUtc)
  ) {
    errors.IssuedToUtc = ["IssuedToUtc must be later than IssuedFromUtc."];
  }
  return {
    cursor: params.get("Cursor") || undefined,
    errors,
    issuedFromUtc,
    issuedToUtc,
    limit,
    params,
  };
}

function finish<T>(value: T, errors: Record<string, string[]>): Parsed<T> {
  return Object.keys(errors).length
    ? {
        ok: false,
        response: invalidRequestProblem("Invalid document filters", errors),
      }
    : { ok: true, value };
}

export function parseCustomerInvoicesQuery(
  request: Request,
): Parsed<CustomerInvoicesListQuery> {
  const read = parseCommon(request);
  const status = read.params.get("Status")?.trim() || undefined;
  if (status && !isCustomerInvoiceDisplayStatus(status)) {
    read.errors.Status = ["Status must be Issued, Overdue, Paid or Void."];
  }
  return finish(
    {
      billingAccountOwnerType: resolveBillingOwnerType(),
      cursor: read.cursor,
      issuedFromUtc: read.issuedFromUtc,
      issuedToUtc: read.issuedToUtc,
      limit: read.limit,
      status:
        status && isCustomerInvoiceDisplayStatus(status) ? status : undefined,
    },
    read.errors,
  );
}

export function parseCustomerReceiptsQuery(
  request: Request,
): Parsed<CustomerReceiptsListQuery> {
  const read = parseCommon(request);
  const source = read.params.get("Source")?.trim();
  if (!source || !isSubscriptionReceiptSource(source)) {
    read.errors.Source = [
      "Source must be SubscriptionPurchase or SubscriptionRenewal.",
    ];
  }
  return finish(
    {
      billingAccountOwnerType: resolveBillingOwnerType(),
      cursor: read.cursor,
      issuedFromUtc: read.issuedFromUtc,
      issuedToUtc: read.issuedToUtc,
      limit: read.limit,
      source:
        source && isSubscriptionReceiptSource(source)
          ? source
          : "SubscriptionPurchase",
    },
    read.errors,
  );
}
