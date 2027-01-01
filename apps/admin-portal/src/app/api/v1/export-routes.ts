import { createExportRoutes } from "@template/api-client/server";
import { cookies } from "next/headers";
import { serverEnv } from "@/config/server-env";
import { ACCESS_TOKEN_COOKIE } from "@/lib/session-cookies";
import { createAppServerApiClient } from "@/lib/server-api";
export const exportRoutes = createExportRoutes({
  baseUrl: serverEnv.API_BASE_URL,
  tenantId: serverEnv.TENANT_ID,
  getClient: createAppServerApiClient,
  getToken: async () => (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value,
  allows: (type) =>
    type === "AdministrativeAudit" ||
    type === "InvoicePdf" ||
    type === "ReceiptPdf",
});
