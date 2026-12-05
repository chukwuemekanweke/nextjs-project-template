import type { ApiOperationOptions, ApiTransport } from "../client";
import type { ListAdminTenantsQuery } from "./contracts";
import { listAdminTenants } from "./operations";

export function createAdminTenantsClient(transport: ApiTransport) {
  return {
    list: (query?: ListAdminTenantsQuery, options?: ApiOperationOptions) =>
      listAdminTenants(transport, query, options),
  };
}

export type AdminTenantsClient = ReturnType<typeof createAdminTenantsClient>;
