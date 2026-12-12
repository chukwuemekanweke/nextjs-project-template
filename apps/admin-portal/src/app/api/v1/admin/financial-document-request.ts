import "server-only";

import {
  financialDocumentSortDirections,
  invoiceDisplayStatuses,
  invoiceSortFields,
  invoiceSourceTypes,
  receiptSortFields,
  receiptSources,
  type AdminInvoicesListRequest,
  type AdminReceiptsListRequest,
} from "@template/api-client/admin-financial-documents";
import { apiRouteError, invalidRequestProblem } from "@/lib/api-route-error";
import { noStoreJson } from "@/lib/no-store-json";

/*
 * Allowlisted query parsing for the admin invoice and receipt list BFFs
 * (CAF-FE-029). Only documented backend parameters are read (PascalCase, as
 * the backend binds them); anything else, including tokens or tenant
 * headers smuggled as parameters, is dropped. Values are checked for shape
 * only, so a malformed boolean, limit, enum, id or timestamp is a 400 here
 * instead of being silently coerced; the backend still applies its own
 * rules (limit range, search lengths, cursor/sort agreement) and its 400 is
 * passed through. `TenantId` only narrows results: the tenant header always
 * comes from server configuration. Cursors are forwarded unchanged.
 */

export type ParsedQuery<T> =
  | Readonly<{ ok: true; value: T }>
  | Readonly<{
      ok: false;
      errors: Readonly<Record<string, ReadonlyArray<string>>>;
    }>;

const GUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const TIMESTAMP =
  /^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}(?::\d{2}(?:\.\d{1,7})?)?(?:Z|[+-]\d{2}:\d{2})$/;
const INTEGER = /^\d{1,9}$/;

/** Backend document ids are GUIDs (`{invoiceId:guid}`, `{receiptId:guid}`). */
export const isDocumentId = (value: string) => GUID.test(value);

class QueryReader {
  readonly errors: Record<string, string[]> = {};
  private readonly params: URLSearchParams;

  constructor(url: string) {
    this.params = new URL(url).searchParams;
  }

  private raw(name: string): string | undefined {
    const value = this.params.get(name)?.trim();
    return value ? value : undefined;
  }

  private fail(name: string, message: string): undefined {
    this.errors[name] = [message];
    return undefined;
  }

  text(name: string): string | undefined {
    return this.raw(name);
  }

  oneOf<T extends string>(name: string, allowed: readonly T[]): T | undefined {
    const value = this.raw(name);
    if (value === undefined) return undefined;
    return (allowed as readonly string[]).includes(value)
      ? (value as T)
      : this.fail(name, `${name} must be one of ${allowed.join(", ")}.`);
  }

  guid(name: string): string | undefined {
    const value = this.raw(name);
    if (value === undefined) return undefined;
    return GUID.test(value)
      ? value
      : this.fail(name, `${name} must be a GUID.`);
  }

  timestamp(name: string): string | undefined {
    const value = this.raw(name);
    if (value === undefined) return undefined;
    return TIMESTAMP.test(value) && Number.isFinite(Date.parse(value))
      ? value
      : this.fail(
          name,
          `${name} must be an ISO 8601 timestamp with an offset.`,
        );
  }

  boolean(name: string): boolean | undefined {
    const value = this.raw(name);
    if (value === undefined) return undefined;
    if (value === "true") return true;
    if (value === "false") return false;
    return this.fail(name, `${name} must be true or false.`);
  }

  limit(): number | undefined {
    const value = this.raw("Limit");
    if (value === undefined) return undefined;
    return INTEGER.test(value)
      ? Number(value)
      : this.fail("Limit", "Limit must be a positive whole number.");
  }

  /** Opaque: forwarded exactly as received. */
  cursor(): string | undefined {
    return this.params.get("Cursor") || undefined;
  }

  result<T extends object>(value: T): ParsedQuery<T> {
    if (Object.keys(this.errors).length > 0) {
      return { errors: this.errors, ok: false };
    }
    return {
      ok: true,
      value: Object.fromEntries(
        Object.entries(value).filter(([, item]) => item !== undefined),
      ) as T,
    };
  }
}

export function parseAdminInvoicesQuery(
  url: string,
): ParsedQuery<AdminInvoicesListRequest> {
  const read = new QueryReader(url);
  return read.result<AdminInvoicesListRequest>({
    billingAccountId: read.guid("BillingAccountId"),
    currencyCode: read.text("CurrencyCode"),
    cursor: read.cursor(),
    customer: read.text("Customer"),
    dueFromUtc: read.timestamp("DueFromUtc"),
    dueToUtc: read.timestamp("DueToUtc"),
    issuedFromUtc: read.timestamp("IssuedFromUtc"),
    issuedToUtc: read.timestamp("IssuedToUtc"),
    limit: read.limit(),
    number: read.text("Number"),
    overdue: read.boolean("Overdue"),
    paidFromUtc: read.timestamp("PaidFromUtc"),
    paidToUtc: read.timestamp("PaidToUtc"),
    sortBy: read.oneOf("SortBy", invoiceSortFields),
    sortDirection: read.oneOf("SortDirection", financialDocumentSortDirections),
    sourceType: read.oneOf("SourceType", invoiceSourceTypes),
    stakeholderId: read.guid("StakeholderId"),
    status: read.oneOf("Status", invoiceDisplayStatuses),
    tenantId: read.guid("TenantId"),
  });
}

export function parseAdminReceiptsQuery(
  url: string,
): ParsedQuery<AdminReceiptsListRequest> {
  const read = new QueryReader(url);
  return read.result<AdminReceiptsListRequest>({
    billingAccountId: read.guid("BillingAccountId"),
    currencyCode: read.text("CurrencyCode"),
    cursor: read.cursor(),
    customer: read.text("Customer"),
    issuedFromUtc: read.timestamp("IssuedFromUtc"),
    issuedToUtc: read.timestamp("IssuedToUtc"),
    limit: read.limit(),
    number: read.text("Number"),
    paidFromUtc: read.timestamp("PaidFromUtc"),
    paidToUtc: read.timestamp("PaidToUtc"),
    sortBy: read.oneOf("SortBy", receiptSortFields),
    sortDirection: read.oneOf("SortDirection", financialDocumentSortDirections),
    source: read.oneOf("Source", receiptSources),
    stakeholderId: read.guid("StakeholderId"),
    tenantId: read.guid("TenantId"),
  });
}

/** Financial documents name customers: never cached or shared. */
export function privateResponse(response: Response): Response {
  response.headers.set("Cache-Control", "no-store, private");
  return response;
}

/** Runs a document read and answers privately, passing backend problems through. */
export async function readFinancialDocuments(
  read: () => Promise<unknown>,
): Promise<Response> {
  try {
    return noStoreJson(await read());
  } catch (error) {
    return privateResponse(apiRouteError(error));
  }
}

export function invalidFiltersResponse(
  title: string,
  errors: Readonly<Record<string, ReadonlyArray<string>>>,
): Response {
  return privateResponse(invalidRequestProblem(title, errors));
}
