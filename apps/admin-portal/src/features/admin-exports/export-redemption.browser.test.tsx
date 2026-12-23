import { createBrowserApiClient } from "@template/api-client/browser";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import { createPortalSessionFetch } from "@/lib/session-fetch";
import { ExportRedemption } from "./export-redemption";

const exportId = "019abc00-0000-7000-8000-000000000099";
const path = `/api/v1/exports/${exportId}`;
const report = (status: string) => ({
  exportId,
  status,
  fileName: "Audit.csv",
  recordCount: 4,
});

function renderExport(fetch: typeof globalThis.fetch, id = exportId) {
  const queryClient = createApiQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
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
    await expect.element(screen.getByText(/not ready yet/i)).toBeVisible();
    await expect.element(screen.getByText(/being generated/i)).toBeVisible();
    expect(requests).toEqual([
      path,
      `${path}/download`,
      "/api/auth/session/refresh",
      `${path}/download`,
      path,
    ]);
  });
});
