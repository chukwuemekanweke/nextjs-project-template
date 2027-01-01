import { handlePdfRequest } from "@template/api-client/server";
import { isSubscriptionReceiptSource } from "@template/api-client/financial-documents";
import { cookies } from "next/headers";
import { ACCESS_TOKEN_COOKIE } from "@/lib/session-cookies";
import { createAppServerApiClient } from "@/lib/server-api";
export async function POST(
  request: Request,
  { params }: { params: Promise<{ receiptId: string }> },
) {
  const { receiptId } = await params;
  return handlePdfRequest(
    request,
    receiptId,
    async () => (await cookies()).get(ACCESS_TOKEN_COOKIE)?.value,
    async (key) => {
      const client = (await createAppServerApiClient()).financialDocuments;
      const options = { signal: request.signal };
      const receipt = await client.receiptDetail({ receiptId }, options);
      if (
        receipt.id.toLowerCase() !== receiptId.toLowerCase() ||
        !isSubscriptionReceiptSource(receipt.source)
      )
        return null;
      return client.requestReceiptPdf({ receiptId }, key, options);
    },
  );
}
