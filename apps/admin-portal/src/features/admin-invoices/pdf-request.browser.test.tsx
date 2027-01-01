import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { it, expect, vi } from "vitest";
import { render } from "vitest-browser-react";

import { createBrowserApiClient } from "@template/api-client/browser";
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
  AdminInvoiceDetailLive,
  AdminInvoiceReceiptLive,
} from "./admin-invoices-live";
import {
  fixtureInvoiceResponse,
  fixtureReceiptResponse,
} from "./invoices-api.preview.fixtures";
import { authenticationKeys } from "@template/api-react/authentication";
const id = "019abc00-0000-7000-8000-000000000099";
function mount(fetch: typeof globalThis.fetch, child: React.ReactNode) {
  const api = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  const queryClient = createApiQueryClient();
  queryClient.setQueryData(authenticationKeys.currentPermissions(), {
    isAdminPortalEligible: true,
    permissions: ["financial-documents.read"],
    roles: [],
  });
  return render(
    <ApiProvider apiClient={api} queryClient={queryClient}>
      {child}
    </ApiProvider>,
  );
}
it.each(["invoice", "receipt"] as const)(
  "confirms the %s PDF and retries only with the original key",
  async (kind) => {
    const bill = fixtureInvoiceResponse(),
      proof = fixtureReceiptResponse();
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
        <AdminInvoiceDetailLive invoiceId={bill.id} />
      ) : (
        <AdminInvoiceReceiptLive invoiceId={bill.id} />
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
      "/api/v1/admin/" + kind + "s/" + documentId + "/export",
    );
    await open.click();
    await confirm.click();
    await expect.element(screen.getByText("PDF requested")).toBeVisible();
    expect(keys).toHaveLength(3);
    expect(keys[2]).not.toBe(keys[0]);
  },
);
