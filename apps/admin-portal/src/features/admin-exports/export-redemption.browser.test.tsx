import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { authenticationKeys } from "@template/api-react/authentication";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { createPortalSessionFetch } from "@/lib/session-fetch";
import { ExportRedemption } from "./export-redemption";

const exportId = "019abc00-0000-7000-8000-000000000099";
const path = `/api/v1/exports/${exportId}`;
let activeQueryClient: ReturnType<typeof createApiQueryClient>;
const report = (status: string, overrides: Record<string, unknown> = {}) => ({
  completedAtUtc: status === "Completed" ? "2026-12-01T00:00:00Z" : null,
  contentType: "text/csv",
  exportId,
  exportType: "AdministrativeAudit",
  expiresAtUtc: null,
  failureCode: null,
  fileSizeInBytes: 100,
  status,
  fileName: "Audit.csv",
  recordCount: 4,
  requestedAtUtc: "2026-12-01T00:00:00Z",
  ...overrides,
});

function renderExport(
  fetch: typeof globalThis.fetch,
  id = exportId,
  seed = true,
) {
  const queryClient = createApiQueryClient();
  activeQueryClient = queryClient;
  queryClient.setDefaultOptions({ queries: { retry: false } });
  if (seed)
    queryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: ["audit.export"],
      roles: [],
    });
  const api = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  return render(
    <ApiProvider apiClient={api} queryClient={queryClient}>
      <ExportRedemption exportId={id} />
    </ApiProvider>,
  );
}

describe("export status and redemption", () => {
  it.each([
    ["Pending", /your export is queued/i],
    ["Processing", /your export is being generated/i],
    ["Completed", /your export is ready/i],
    ["Failed", /could not be generated/i],
    ["Expired", /this export has expired/i],
  ] as const)("presents the %s state", async (status, message) => {
    const fetch = vi.fn(async () => Response.json(report(status)));
    const screen = await renderExport(fetch);
    await expect.element(screen.getByText(message)).toBeVisible();
  });

  it.each(["InvoicePdf", "ReceiptPdf"])(
    "requires financial read for %s and omits audit links",
    async (exportType) => {
      const screen = await renderExport(async () =>
        Response.json(report("Completed", { exportType })),
      );
      await expect
        .element(screen.getByText(/no longer authorized/i))
        .toBeVisible();
      activeQueryClient.setQueryData(authenticationKeys.currentPermissions(), {
        isAdminPortalEligible: true,
        permissions: ["financial-documents.read"],
        roles: [],
      });
      await expect
        .element(screen.getByRole("button", { name: "Download PDF" }))
        .toBeEnabled();
      await expect
        .element(screen.getByRole("link", { name: "Back to audit history" }))
        .not.toBeInTheDocument();
      activeQueryClient.setQueryData(authenticationKeys.currentPermissions(), {
        isAdminPortalEligible: true,
        permissions: [],
        roles: [],
      });
      await expect
        .element(screen.getByText(/no longer authorized/i))
        .toBeVisible();
    },
  );

  it.each(["loading", "unavailable", "stale"])(
    "uses backend status and download authorization while permissions are %s",
    async (state) => {
      const screen = await renderExport(
        async (input) =>
          String(input).endsWith("/download")
            ? Response.json({ code: "forbidden" }, { status: 403 })
            : Response.json(report("Completed")),
        exportId,
        state === "stale",
      );
      const button = screen.getByRole("button", { name: "Download export" });
      if (state !== "loading") {
        await activeQueryClient
          .fetchQuery({
            queryKey: authenticationKeys.currentPermissions(),
            queryFn: async () => {
              throw new Error("offline");
            },
            retry: false,
            staleTime: 0,
          })
          .catch(() => {});
        await vi.waitFor(() =>
          expect(
            activeQueryClient.getQueryState(
              authenticationKeys.currentPermissions(),
            )?.status,
          ).toBe("error"),
        );
      }
      await expect.element(button).toBeEnabled();
      await button.click();
      await expect
        .element(screen.getByText(/no longer authorized/i))
        .toBeVisible();
      await activeQueryClient.invalidateQueries();
      await expect.element(button).not.toBeInTheDocument();
    },
  );

  it.each(["AdministrativeAudit", "InvoicePdf", "ReceiptPdf"])(
    "only presents a safe failure reference while authorized for %s",
    async (exportType) => {
      const screen = await renderExport(async () =>
        Response.json(
          report("Failed", {
            exportType,
            failureCode: "resource_limit_exceeded",
          }),
        ),
      );
      const permissions = (
        permissions: string[],
        isAdminPortalEligible = true,
      ) =>
        activeQueryClient.setQueryData(
          authenticationKeys.currentPermissions(),
          { permissions, isAdminPortalEligible, roles: [] },
        );
      permissions(["audit.export", "financial-documents.read"]);
      const reference = screen.getByText(
        "Error reference: resource_limit_exceeded",
      );
      await expect
        .element(screen.getByText(/could not be generated/i))
        .toBeVisible();
      await expect.element(reference).toBeVisible();
      permissions([]);
      await expect
        .element(screen.getByText(/no longer authorized/i))
        .toBeVisible();
      await expect.element(reference).not.toBeInTheDocument();
      permissions(["audit.export", "financial-documents.read"], false);
      await expect.element(reference).not.toBeInTheDocument();
    },
  );

  it("blocks unknown types even without a permission snapshot", async () => {
    const screen = await renderExport(
      async () => Response.json(report("Completed", { exportType: "Future" })),
      exportId,
      false,
    );
    await expect
      .element(screen.getByText(/no longer authorized/i))
      .toBeVisible();
    await expect.element(screen.getByRole("button")).not.toBeInTheDocument();
  });

  it("hides a cached diagnostic after a denied status refresh", async () => {
    let denied = false;
    const screen = await renderExport(async () =>
      denied
        ? Response.json({ code: "forbidden" }, { status: 403 })
        : Response.json(
            report("Failed", { failureCode: "resource_limit_exceeded" }),
          ),
    );
    const reference = screen.getByText(/resource_limit_exceeded/);
    await expect.element(reference).toBeVisible();
    denied = true;
    await activeQueryClient.invalidateQueries();
    await expect.element(screen.getByText(/not allowed/i)).toBeVisible();
    await expect.element(reference).not.toBeInTheDocument();
  });

  it("reports an invalid link without making a request", async () => {
    const fetch = vi.fn<typeof globalThis.fetch>();
    const screen = await renderExport(fetch, "invalid");
    await expect
      .element(screen.getByText(/export link is malformed/i))
      .toBeVisible();
    expect(fetch).not.toHaveBeenCalled();
  });

  it("refreshes an expired session and then handles a download conflict in the page", async () => {
    const requests: string[] = [];
    let status = "Completed";
    let expired = true;
    const fetch = createPortalSessionFetch({
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const pathname = new URL(request.url).pathname;
        requests.push(pathname);
        if (pathname.endsWith("/refresh")) {
          expired = false;
          return new Response(null, { status: 204 });
        }
        if (pathname.endsWith("/download")) {
          if (expired)
            return Response.json(
              { code: "authentication_required" },
              { status: 401 },
            );
          expect(request.headers.get("accept")).toBe("application/json");
          status = "Processing";
          return Response.json(
            { code: "export_not_ready", correlationId: "fixture:1" },
            { status: 409 },
          );
        }
        return Response.json(report(status));
      },
    });
    const screen = await renderExport(fetch);
    await screen.getByRole("button", { name: "Download export" }).click();
    await expect.element(screen.getByText(/being generated/i)).toBeVisible();
    await expect
      .element(screen.getByText(/not ready yet/i))
      .not.toBeInTheDocument();
    expect(requests).toEqual([
      path,
      `${path}/download`,
      "/api/auth/session/refresh",
      `${path}/download`,
      path,
    ]);
  });

  it.each([
    [401, /sign in again/i],
    [403, /no longer authorized/i],
    [404, /no longer available/i],
    [410, /has expired/i],
  ] as const)(
    "removes download after a terminal %s response",
    async (status, message) => {
      const fetch = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const request = new Request(input, init);
          return request.url.endsWith("/download")
            ? Response.json({ code: "download_rejected" }, { status })
            : Response.json(report("Completed"));
        },
      );
      const screen = await renderExport(fetch);
      await screen.getByRole("button", { name: "Download export" }).click();
      await expect.element(screen.getByText(message)).toBeVisible();
      await expect
        .element(screen.getByRole("button", { name: "Download export" }))
        .not.toBeInTheDocument();
      expect(screen.container.textContent).not.toContain(
        "Your export is ready",
      );
    },
  );

  it("preserves Retry-After feedback and allows a later attempt", async () => {
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        return request.url.endsWith("/download")
          ? Response.json(
              { code: "rate_limited" },
              { headers: { "Retry-After": "30" }, status: 429 },
            )
          : Response.json(report("Completed"));
      },
    );
    const screen = await renderExport(fetch);
    await screen.getByRole("button", { name: "Download export" }).click();
    await expect.element(screen.getByText(/30 seconds/i)).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Download export" }))
      .toBeEnabled();
  });

  it.each([
    ["network", undefined],
    ["server", 503],
  ] as const)(
    "keeps a valid export retryable after a %s failure",
    async (_kind, status) => {
      const fetch = vi.fn(
        async (input: RequestInfo | URL, init?: RequestInit) => {
          const request = new Request(input, init);
          if (!request.url.endsWith("/download")) {
            return Response.json(report("Completed"));
          }
          if (status === undefined) throw new TypeError("Offline");
          return Response.json(
            { code: "service_unavailable", status },
            {
              headers: { "Content-Type": "application/problem+json" },
              status,
            },
          );
        },
      );
      const screen = await renderExport(fetch);
      await screen.getByRole("button", { name: "Download export" }).click();
      await expect
        .element(
          screen.getByText(/check your connection|temporarily unavailable/i),
        )
        .toBeVisible();
      await expect
        .element(screen.getByRole("button", { name: "Download export" }))
        .toBeEnabled();
    },
  );

  it("prevents duplicate download requests", async () => {
    let downloads = 0;
    let resolveDownload: ((response: Response) => void) | undefined;
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        if (!request.url.endsWith("/download")) {
          return Response.json(report("Completed"));
        }
        downloads += 1;
        return new Promise<Response>((resolve) => {
          resolveDownload = resolve;
        });
      },
    );
    const screen = await renderExport(fetch);
    const button = screen.getByRole("button", { name: "Download export" });
    await button.click();
    await vi.waitFor(() => expect(downloads).toBe(1));
    await button.click({ force: true });
    expect(downloads).toBe(1);
    resolveDownload?.(
      Response.json(
        { code: "service_unavailable", status: 503 },
        {
          headers: { "Content-Type": "application/problem+json" },
          status: 503,
        },
      ),
    );
    await expect
      .element(screen.getByText(/temporarily unavailable/i))
      .toBeVisible();
  });

  it("revalidates a completed export once when its expiry is reached", async () => {
    let reads = 0;
    const expiresAtUtc = new Date(Date.now() + 100).toISOString();
    const fetch = vi.fn(async () => {
      reads += 1;
      return Response.json(
        report(reads === 1 ? "Completed" : "Expired", { expiresAtUtc }),
      );
    });
    const screen = await renderExport(fetch);
    await expect
      .element(screen.getByRole("button", { name: "Download export" }))
      .toBeEnabled();
    await expect.element(screen.getByText(/has expired/i)).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Download export" }))
      .not.toBeInTheDocument();
    expect(fetch).toHaveBeenCalledTimes(2);
  });

  it("suppresses an audit download on confirmed permission loss and restores it without reopening anything", async () => {
    const fetch = vi.fn(async () => Response.json(report("Completed")));
    const screen = await renderExport(fetch);
    await expect
      .element(screen.getByRole("button", { name: "Download export" }))
      .toBeEnabled();

    activeQueryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: [],
      roles: [],
    });
    await expect
      .element(screen.getByText(/no longer authorized/i))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Download export" }))
      .not.toBeInTheDocument();

    activeQueryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: ["audit.export"],
      roles: [],
    });
    await expect
      .element(screen.getByRole("button", { name: "Download export" }))
      .toBeEnabled();
  });
});
