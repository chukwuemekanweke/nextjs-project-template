import { createPortalSessionFetch } from "@/lib/session-fetch";
import {
  logoutPortalSession,
  pdfRequests,
  resetPortalSessionTermination,
} from "@/lib/logout";
import {
  createPdfRequestSession,
  usePdfRequest,
} from "@template/api-react/exports";
import { afterEach } from "vitest";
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

afterEach(() => resetPortalSessionTermination());

it.each(["invoice", "receipt"] as const)(
  "keeps the %s key across timeouts, remounts and invalid 202 until explicit conflict cancellation",
  async (kind) => {
    const keys: string[] = [];
    const show = () =>
      mount(
        async (_, init) => {
          keys.push(new Headers(init?.headers).get("Idempotency-Key")!);
          switch (keys.length) {
            case 1:
              throw new DOMException("timeout", "TimeoutError");
            case 2:
              return Response.json({}, { status: 202 });
            case 3:
              return Response.json({ code: "conflict" }, { status: 409 });
            default:
              return Response.json(
                { exportId: id, status: "Pending" },
                { status: 202 },
              );
          }
        },
        <PdfRequest kind={kind} id={id} />,
      );
    let screen = await show();
    const click = async (name: string) =>
      screen.getByRole("button", { name }).click();
    const request = async () => {
      await click("Email PDF");
      await click("Request PDF");
    };
    await request();
    await expect.element(screen.getByText(/couldn't confirm/)).toBeVisible();
    await screen.unmount();
    screen = await show();
    await request();
    await expect.element(screen.getByText(/couldn't confirm/)).toBeVisible();
    await click("Cancel");
    await request();
    await expect.element(screen.getByText(/start a new request/)).toBeVisible();
    await click("Cancel");
    await request();
    await expect.element(screen.getByText("PDF requested")).toBeVisible();
    expect(keys[0]).toMatch(
      /^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,
    );
    expect(keys.slice(0, 3)).toEqual(Array(3).fill(keys[0]));
    expect(keys[3]).not.toBe(keys[0]);
  },
);

type Submit = Parameters<typeof usePdfRequest>[3];
async function action(
  submit: Submit,
  session = pdfRequests,
  kind: "invoice" | "receipt" = "invoice",
  documentId: string = id,
) {
  function Probe() {
    const request = usePdfRequest(session, kind, documentId, submit);
    return (
      <button onClick={request.open ? request.confirm : request.start}>
        {request.open ? "confirm" : "open"}
      </button>
    );
  }
  const screen = await render(<Probe />);
  await screen.getByText("open").click();
  const confirm = async () => screen.container.querySelector("button")!.click();
  return { screen, confirm };
}

it("shares one flight, survives navigation and ignores late acceptance after a newer request", async () => {
  let resolve!: (value: typeof accepted) => void;
  const old = new Promise<typeof accepted>((done) => {
    resolve = done;
  });
  const accepted = { exportId: id, status: "Pending" };
  const submit = vi
    .fn<Submit>()
    .mockReturnValueOnce(old)
    .mockResolvedValueOnce(accepted)
    .mockRejectedValue(new Error("offline"));
  const first = await action(submit);
  const other = await action(submit);
  await first.confirm();
  await other.confirm();
  expect(submit).toHaveBeenCalledTimes(1);
  await first.screen.unmount();
  expect(submit.mock.calls[0]![0].signal.aborted).toBe(true);
  await other.confirm();
  await expect.element(other.screen.getByText("open")).toBeVisible();
  await other.screen.getByText("open").click();
  await other.confirm();
  resolve(accepted);
  await old;
  await other.confirm();
  const keys = submit.mock.calls.map(([input]) => input.key);
  expect(keys).toEqual([keys[0], keys[0], keys[2], keys[2]]);
  expect(keys[2]).not.toBe(keys[0]);
});

it("isolates document, portal and tenant sessions and discards keys on logout and account replacement", async () => {
  const submit = vi.fn<Submit>().mockRejectedValue(new Error("offline"));
  for (const view of [
    await action(submit),
    await action(submit, pdfRequests, "receipt"),
    await action(submit, pdfRequests, "invoice", crypto.randomUUID()),
    await action(submit, createPdfRequestSession()),
  ]) {
    await view.confirm();
    await view.screen.unmount();
  }
  await logoutPortalSession({ skipBffLogout: true, redirect: () => {} });
  expect(pdfRequests.attempts.size).toBe(0);
  resetPortalSessionTermination();
  const next = await action(submit);
  await next.confirm();
  await next.screen.unmount();
  resetPortalSessionTermination();
  await (await action(submit)).confirm();
  expect(new Set(submit.mock.calls.map(([input]) => input.key)).size).toBe(6);
});

it("preserves unresolved keys through ordinary token refresh and aborts active attempts on termination", async () => {
  const submit = vi
    .fn<Submit>()
    .mockRejectedValueOnce(new Error("offline"))
    .mockImplementation(() => new Promise(() => {}));
  const view = await action(submit);
  await view.confirm();
  let refreshed = false;
  const fetch = createPortalSessionFetch({
    fetch: async (input) => {
      if (String(input).endsWith("/refresh")) {
        refreshed = true;
        return new Response(null, { status: 204 });
      }
      return refreshed
        ? Response.json({})
        : Response.json({ code: "authentication_required" }, { status: 401 });
    },
  });
  await fetch("/api/profile");
  expect(refreshed).toBe(true);
  await view.confirm();
  const second = submit.mock.calls[1]![0];
  expect(second.key).toBe(submit.mock.calls[0]![0].key);
  await logoutPortalSession({ skipBffLogout: true, redirect: () => {} });
  expect(second.signal.aborted).toBe(true);
  expect(pdfRequests.attempts.size).toBe(0);
});
