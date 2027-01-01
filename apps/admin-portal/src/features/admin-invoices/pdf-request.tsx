"use client";
import { useAdminPdfRequest } from "@template/api-react/admin-financial-documents";
import { usePdfRequest } from "@template/api-react/exports";
import { pdfRequests } from "@/lib/logout";
import { PdfAction } from "@template/dashboard-ui";
export function PdfRequest({
  kind,
  id,
}: {
  kind: "invoice" | "receipt";
  id: string;
}) {
  const mutation = useAdminPdfRequest();
  const action = usePdfRequest(pdfRequests, kind, id, mutation.mutateAsync);
  return <PdfAction {...action} />;
}
