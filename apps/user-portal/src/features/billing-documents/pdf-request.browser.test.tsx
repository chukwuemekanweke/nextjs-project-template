import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { it, expect, vi } from "vitest";
import { render } from "vitest-browser-react";
import { PdfRequest } from "./pdf-request";
import { createUserPortalBrowserApi } from "@/lib/browser-api";
import { ExportRedemption } from "./export-redemption";
vi.mock("@/config/env", () => ({
  branding: {
    productName: "Template",
    portals: { admin: "Admin Portal", user: "User Portal" },
  },
}));
vi.mock("next/navigation", () => ({
  useSearchParams: () => new URLSearchParams(),
  useRouter: () => ({}),
  usePathname: () => "/",
}));
import {
  CustomerInvoiceDetailLive,
  CustomerReceiptDetailLive,
} from "./billing-documents-live";
import { invoice, receipt } from "./billing-api.preview.fixtures";
const id = "019abc00-0000-7000-8000-000000000099";
function mount(fetch: typeof globalThis.fetch, child: React.ReactNode) {
  const api = createUserPortalBrowserApi({
    apiBaseUrl: "https://backend.test",
    tenantId: id,
    fetch,
  });
  return render(
    <ApiProvider apiClient={api} queryClient={createApiQueryClient()}>
      {child}
    </ApiProvider>,
  );
}
it.each(["invoice", "receipt"] as const)(
  "confirms the %s PDF and retries only with the original key",
  async (kind) => {
    const bill = invoice(),
      proof = receipt("SubscriptionPurchase");
    const documentId = kind === "invoice" ? bill.id : proof.id;
    const keys: string[] = [],
      paths: string[] = [];
    const screen = await mount(
      async (input, init) => {
        if (init?.method === "GET") {
          const path = new URL(String(input), window.location.origin).pathname;
          return Response.json(
            path.endsWith(bill.id)
              ? bill
              : path.endsWith(proof.id)
                ? proof
                : [],
          );
        }
        paths.push(new URL(String(input), window.location.origin).pathname);
        keys.push(new Headers(init?.headers).get("Idempotency-Key") ?? "");
        if (keys.length === 1) throw new TypeError("offline");
        return Response.json(
          { exportId: id, status: "Pending" },
          { status: 202 },
        );
      },
      kind === "invoice" ? (
        <CustomerInvoiceDetailLive invoiceId={bill.id} />
      ) : (
        <CustomerReceiptDetailLive receiptId={proof.id} />
      ),
    );
    const open = screen.getByRole("button", { name: "Email PDF" }),
      confirm = screen.getByRole("button", { name: "Request PDF" });
    await expect
      .element(screen.getByRole("button", { name: "Print" }))
      .toBeVisible();
    await open.click();
    await screen.getByRole("button", { name: "Cancel" }).click();
    expect(keys).toHaveLength(0);
    await open.click();
    const button = confirm.element() as HTMLButtonElement;
    button.click();
    button.click();
    await expect.element(screen.getByText(/couldn't confirm/)).toBeVisible();
    expect(keys).toHaveLength(1);
    await confirm.click();
    await expect.element(screen.getByText("PDF requested")).toBeVisible();
    expect(keys[0]).toMatch(/^[a-f0-9-]{36}$/);
    expect(keys[1]).toBe(keys[0]);
    expect(paths[0]).toBe(
      "/api/billing/" + kind + "s/" + documentId + "/export",
    );
    await open.click();
    await confirm.click();
    await expect.element(screen.getByText("PDF requested")).toBeVisible();
    expect(keys).toHaveLength(3);
    expect(keys[2]).not.toBe(keys[0]);
  },
);
it.each([
  ["Completed", "already generated"],
  ["Failed", "request failed"],
  ["Expired", "link expired"],
  ["Unknown", "status is unavailable"],
] as const)(
  "does not announce a queued PDF for %s",
  async (status, message) => {
    const screen = await mount(
      async () => Response.json({ exportId: id, status }, { status: 202 }),
      <PdfRequest kind="invoice" id={id} />,
    );
    await screen.getByRole("button", { name: "Email PDF" }).click();
    await screen.getByRole("button", { name: "Request PDF" }).click();
    await expect.element(screen.getByText(new RegExp(message))).toBeVisible();
    await expect
      .element(screen.getByText("PDF requested"))
      .not.toBeInTheDocument();
  },
);
it.each([
  [422, /verified email address is required/],
  [403, /no longer have permission/],
  [404, /document is unavailable/],
  [409, /start a new request/],
] as const)("explains a %s refusal", async (status, message) => {
  const screen = await mount(
    async () =>
      Response.json(
        {
          code:
            status === 422
              ? "financial_document_export_verified_email_required"
              : "forbidden",
        },
        { status, headers: { "Content-Type": "application/problem+json" } },
      ),
    <PdfRequest kind="receipt" id={id} />,
  );
  await screen.getByRole("button", { name: "Email PDF" }).click();
  await screen.getByRole("button", { name: "Request PDF" }).click();
  await expect.element(screen.getByText(message)).toBeVisible();
  await expect
    .element(screen.getByText("PDF requested"))
    .not.toBeInTheDocument();
});
it("redeems via same-origin routes and stops after permission loss", async () => {
  const paths: string[] = [];
  const screen = await mount(
    async (input) => {
      paths.push(String(input));
      return paths.length === 1
        ? Response.json({
            exportType: "ReceiptPdf",
            exportId: id,
            status: "Completed",
          })
        : Response.json({ code: "forbidden" }, { status: 403 });
    },
    <ExportRedemption exportId={id} />,
  );
  const button = screen.getByRole("button", { name: "Download PDF" });
  await button.click();
  await expect.element(screen.getByText(/no longer authorized/)).toBeVisible();
  await expect.element(button).not.toBeInTheDocument();
  expect(paths).toEqual([
    "/api/exports/" + id,
    "/api/exports/" + id + "/download",
  ]);
});
