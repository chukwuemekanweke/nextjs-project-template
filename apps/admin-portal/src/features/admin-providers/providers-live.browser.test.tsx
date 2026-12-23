import { createBrowserApiClient } from "@template/api-client/browser";
import { adminPaymentsKeys } from "@template/api-react/admin-payments";
import { authenticationKeys } from "@template/api-react/authentication";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { createPortalSessionFetch } from "@/lib/session-fetch";
import { ProvidersLive } from "./providers-live";

const providerId = "019abc00-0000-7000-8000-000000000077";
const providersPath = "/api/v1/payment-providers";

const row = (isActive: boolean) => ({
  id: providerId,
  isActive,
  providerKey: "fixture-pay",
  providerName: "Fixture Pay",
});

async function renderProviders(fetch: typeof globalThis.fetch) {
  const queryClient = createApiQueryClient();
  queryClient.setDefaultOptions({ queries: { retry: false } });
  queryClient.setQueryData(authenticationKeys.currentPermissions(), {
    isAdminPortalEligible: true,
    permissions: ["payments.read", "payments.manage"],
    roles: [],
  });
  const api = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  return {
    queryClient,
    screen: await render(
      <ApiProvider apiClient={api} queryClient={queryClient}>
        <ProvidersLive />
      </ApiProvider>,
    ),
  };
}

async function typeCode(code = "012345") {
  await userEvent.click(page.getByLabelText("Character 1 of 6"));
  await userEvent.keyboard(code);
}

async function confirm(label: "Activate" | "Deactivate") {
  await typeCode();
  await page.getByRole("button", { exact: true, name: label }).click();
}

describe("live provider management", () => {
  it("reports successful activation separately from a failed refresh, recovers, and deactivates", async () => {
    let active = false;
    let failRefresh = false;
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const pathname = new URL(request.url).pathname;
        if (pathname.endsWith("/me/permissions")) {
          return Response.json({
            isAdminPortalEligible: true,
            permissions: ["payments.read", "payments.manage"],
            roles: [],
          });
        }
        if (pathname === providersPath && request.method === "GET") {
          if (failRefresh) {
            failRefresh = false;
            throw new TypeError("Background refresh failed");
          }
          return Response.json([row(active)]);
        }
        if (pathname.endsWith(`/payment-providers/${providerId}/activation`)) {
          const body = (await request.json()) as { isActive: boolean };
          expect(request.headers.get("X-Admin-Step-Up-Code")).toBe("012345");
          active = body.isActive;
          if (active) failRefresh = true;
          return new Response(null, { status: 204 });
        }
        throw new Error(`Unexpected request: ${request.method} ${pathname}`);
      },
    );
    const { screen } = await renderProviders(fetch);
    await expect.element(screen.getByText("Fixture Pay")).toBeVisible();

    await screen
      .getByRole("button", { name: "Make active Fixture Pay" })
      .click();
    await confirm("Activate");
    await expect
      .element(screen.getByText(/Fixture Pay is now active/))
      .toBeVisible();
    await expect
      .element(screen.getByText(/Provider information may be out of date/))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Make active Fixture Pay" }))
      .toBeDisabled();
    await screen.getByRole("button", { name: "Refresh" }).click();
    await expect
      .element(screen.getByText(/Provider information may be out of date/))
      .not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Deactivate Fixture Pay" }))
      .toBeEnabled();

    await screen
      .getByRole("button", { name: "Deactivate Fixture Pay" })
      .click();
    await confirm("Deactivate");
    await expect
      .element(screen.getByText(/Fixture Pay is now inactive/))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Make active Fixture Pay" }))
      .toBeEnabled();
  });

  it("does not refresh or replay an invalid authenticator code", async () => {
    const paths: string[] = [];
    const fetch = createPortalSessionFetch({
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const pathname = new URL(request.url).pathname;
        paths.push(pathname);
        if (pathname.endsWith("/me/permissions")) {
          return Response.json({
            isAdminPortalEligible: true,
            permissions: ["payments.read", "payments.manage"],
            roles: [],
          });
        }
        if (pathname === providersPath) return Response.json([row(false)]);
        if (pathname.endsWith("/activation")) {
          return Response.json(
            { code: "mfa_verification_failed", status: 401 },
            {
              headers: { "Content-Type": "application/problem+json" },
              status: 401,
            },
          );
        }
        throw new Error(`Unexpected request: ${pathname}`);
      },
    });
    const { screen } = await renderProviders(fetch);
    await expect.element(screen.getByText("Fixture Pay")).toBeVisible();
    await screen
      .getByRole("button", { name: "Make active Fixture Pay" })
      .click();
    await confirm("Activate");
    await expect.element(screen.getByText(/wasn't accepted/i)).toBeVisible();
    expect(paths.filter((path) => path.endsWith("/activation"))).toHaveLength(
      1,
    );
    expect(paths.some((path) => path.endsWith("/refresh"))).toBe(false);
  });

  it("does not replay a privileged mutation after refreshing an expired session", async () => {
    const paths: string[] = [];
    const fetch = createPortalSessionFetch({
      fetch: async (input, init) => {
        const request = new Request(input, init);
        const pathname = new URL(request.url).pathname;
        paths.push(pathname);
        if (pathname.endsWith("/refresh")) {
          return new Response(null, { status: 204 });
        }
        if (pathname.endsWith("/me/permissions")) {
          return Response.json({
            isAdminPortalEligible: true,
            permissions: ["payments.read", "payments.manage"],
            roles: [],
          });
        }
        if (pathname === providersPath) return Response.json([row(false)]);
        if (pathname.endsWith("/activation")) {
          return Response.json(
            { code: "authentication_required", status: 401 },
            {
              headers: { "Content-Type": "application/problem+json" },
              status: 401,
            },
          );
        }
        throw new Error(`Unexpected request: ${pathname}`);
      },
    });
    const { screen } = await renderProviders(fetch);
    await expect.element(screen.getByText("Fixture Pay")).toBeVisible();
    await screen
      .getByRole("button", { name: "Make active Fixture Pay" })
      .click();
    await confirm("Activate");
    await expect
      .element(screen.getByText(/session or authenticator check/i))
      .toBeVisible();
    expect(paths.filter((path) => path.endsWith("/activation"))).toHaveLength(
      1,
    );
    expect(paths.filter((path) => path.endsWith("/refresh"))).toHaveLength(1);
  });

  it("ignores duplicate confirmations while activation is in flight", async () => {
    let active = false;
    let resolveMutation: ((response: Response) => void) | undefined;
    let mutations = 0;
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        const pathname = new URL(request.url).pathname;
        if (pathname.endsWith("/me/permissions")) {
          return Response.json({
            isAdminPortalEligible: true,
            permissions: ["payments.read", "payments.manage"],
            roles: [],
          });
        }
        if (pathname === providersPath) return Response.json([row(active)]);
        if (pathname.endsWith("/activation")) {
          mutations += 1;
          active = true;
          return new Promise<Response>((resolve) => {
            resolveMutation = resolve;
          });
        }
        throw new Error(`Unexpected request: ${pathname}`);
      },
    );
    const { screen } = await renderProviders(fetch);
    await expect.element(screen.getByText("Fixture Pay")).toBeVisible();
    await screen
      .getByRole("button", { name: "Make active Fixture Pay" })
      .click();
    await typeCode();
    const activate = page.getByRole("button", {
      exact: true,
      name: "Activate",
    });
    await activate.click();
    await vi.waitFor(() => expect(mutations).toBe(1));
    await activate.click({ force: true });
    expect(mutations).toBe(1);
    resolveMutation?.(new Response(null, { status: 204 }));
    await expect
      .element(screen.getByText(/Fixture Pay is now active/))
      .toBeVisible();
  });

  it("dismisses an old confirmation when permissions or provider state change", async () => {
    const fetch = vi.fn(async () => Response.json([row(false)]));
    const { queryClient, screen } = await renderProviders(fetch);
    await expect.element(screen.getByText("Fixture Pay")).toBeVisible();
    await screen
      .getByRole("button", { name: "Make active Fixture Pay" })
      .click();
    await expect.element(screen.getByRole("dialog")).toBeVisible();

    queryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: ["payments.read"],
      roles: [],
    });
    await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();

    queryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: ["payments.read", "payments.manage"],
      roles: [],
    });
    await screen
      .getByRole("button", { name: "Make active Fixture Pay" })
      .click();
    await expect.element(screen.getByRole("dialog")).toBeVisible();
    queryClient.setQueryData(adminPaymentsKeys.providers(), [row(true)]);
    await expect.element(screen.getByRole("dialog")).not.toBeInTheDocument();
    await expect
      .element(screen.getByRole("button", { name: "Deactivate Fixture Pay" }))
      .toBeEnabled();
  });
});
