import { handlePdfRequest } from "@template/api-client/server";

import { cookies } from "next/headers";
import { ACCESS_TOKEN_COOKIE } from "@/lib/session-cookies";
import { createAppServerApiClient } from "@/lib/server-api";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ invoiceId: string }> },
) {
  const { invoiceId } = await params;
  return handlePdfRequest(
    request,
    invoiceId,
    async () => (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value,
    async (key) => {
      const client = (await createAppServerApiClient()).adminFinancialDocuments;
      const options = { signal: request.signal };

      return client.requestInvoicePdf({ invoiceId }, key, options);
    },
  );
}
