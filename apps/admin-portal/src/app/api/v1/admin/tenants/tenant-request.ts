import {
  adminTenantSearchMaxLength,
  adminTenantsMaxLimit,
  type ListAdminTenantsQuery,
} from "@template/api-client/admin-tenants";

/*
 * Allowlisted tenant directory query: only `Search` (trimmed, at most 200
 * characters, dropped when blank), `Cursor` (opaque, bounded) and `Limit`
 * (1–100) are forwarded; anything else in the URL is dropped.
 */

const CURSOR = /^[A-Za-z0-9._~+/=-]{1,512}$/;

type Parsed =
  | Readonly<{ ok: true; value: ListAdminTenantsQuery }>
  | Readonly<{ ok: false; title: string }>;

export function parseTenantQuery(url: string): Parsed {
  const params = new URL(url).searchParams;
  const query: ListAdminTenantsQuery = {};
  const search = params.get("Search")?.trim();
  if (search) {
    if (search.length > adminTenantSearchMaxLength)
      return { ok: false, title: "Search is too long." };
    query.search = search;
  }
  const cursor = params.get("Cursor");
  if (cursor !== null) {
    if (!CURSOR.test(cursor)) return { ok: false, title: "Invalid Cursor." };
    query.cursor = cursor;
  }
  const limit = params.get("Limit");
  if (limit !== null) {
    const value = Number(limit);
    if (!/^\d{1,3}$/.test(limit) || value < 1 || value > adminTenantsMaxLimit)
      return {
        ok: false,
        title: `Limit must be between 1 and ${adminTenantsMaxLimit}.`,
      };
    query.limit = value;
  }
  return { ok: true, value: query };
}
