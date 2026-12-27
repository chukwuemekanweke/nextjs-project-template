import { createBrowserApiClient } from "@template/api-client/browser";
import {
  authenticationKeys,
  invalidateCurrentPermissions,
} from "@template/api-react/authentication";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { exportKeys } from "@template/api-react/exports";
import { afterEach, describe, expect, it, vi } from "vitest";
import { resetPortalSessionTermination } from "@/lib/logout";
import { page } from "vitest/browser";
import { render } from "vitest-browser-react";

/*
 * The shell's access decisions with the real current-permissions query: a
 * real API client and TanStack Query client run, only the network answers
 * are scripted. Termination runs the real shared workflow (cancel, BFF
 * logout, cache clear); only its logout request and navigation are stubbed.
 */

const termination = vi.hoisted(() => ({
  logoutFetch: vi.fn(async () =>
    Response.json({
      localCleanup: "confirmed",
      backendRevocation: "confirmed",
    }),
  ),
  redirect: vi.fn(),
}));
const logout = vi.hoisted(() => vi.fn());

vi.mock("next/navigation", () => ({ usePathname: () => "/users" }));
vi.mock("@/config/env", () => ({
  branding: { portals: { admin: "Admin Portal" }, productName: "Template" },
}));
vi.mock("@/lib/session-fetch", async (importOriginal) => {
  const actual = await importOriginal<typeof import("@/lib/session-fetch")>();
  const { logoutPortalSession } = await import("@/lib/logout");
  logout.mockImplementation((options: object) =>
    logoutPortalSession({
      ...options,
      fetch: termination.logoutFetch,
      redirect: termination.redirect,
    }),
  );
  return { ...actual, terminatePortalSession: logout };
});

import { AdminLayoutShell } from "./admin-layout-shell";

type Answer = Readonly<{ status: number; body?: unknown }>;

const supportAgent = {
  isAdminPortalEligible: true,
  permissions: ["subscriptions.read", "users.read"],
  roles: ["SupportAgent"],
};
const unavailable: Answer = {
  body: { code: "service_unavailable", correlationId: "0HN8:5", status: 503 },
  status: 503,
};

/** Scripted answers for `GET /api/v1/authentication/me/permissions`. */
async function renderShell(
  answers: Answer[],
  { held: startHeld = false, last = answers.at(-1)! } = {},
) {
  const requests: string[] = [];
  const pending: Array<() => void> = [];
  let held = startHeld;
  const fetch = vi.fn(async (input: RequestInfo | URL) => {
    const url = input instanceof Request ? input.url : String(input);
    requests.push(new URL(url).pathname);
    if (held) await new Promise<void>((resolve) => pending.push(resolve));
    const answer = answers.shift() ?? last;
    return Response.json(answer.body ?? null, {
      headers: {
        "content-type":
          answer.status >= 400
            ? "application/problem+json"
            : "application/json",
      },
      status: answer.status,
    });
  });
  const queryClient = createApiQueryClient();
  // Keep the shared retry policy (two retries for 5xx) but without waiting.
  queryClient.setQueryDefaults(authenticationKeys.currentPermissions(), {
    retryDelay: 1,
  });
  const apiClient = createBrowserApiClient({
    baseUrl: "http://portal.test",
    fetch,
  });
  const screen = await render(
    <ApiProvider apiClient={apiClient} queryClient={queryClient}>
      <AdminLayoutShell>
        <p>Users page</p>
      </AdminLayoutShell>
    </ApiProvider>,
  );
  return {
    queryClient,
    release: () => {
      held = false;
      pending.splice(0).forEach((resolve) => resolve());
    },
    requests,
    screen,
  };
}

const navLink = (name: string) =>
  page
    .getByRole("navigation", { name: "Admin navigation" })
    .first()
    .getByRole("link", { exact: true, name });

afterEach(() => {
  logout.mockClear();
  termination.logoutFetch.mockClear();
  termination.redirect.mockClear();
  resetPortalSessionTermination();
});

describe("AdminLayoutShell access (real permissions query)", () => {
  it("shows unrestricted destinations while loading, then the caller's own", async () => {
    const shell = await renderShell([{ body: supportAgent, status: 200 }], {
      held: true,
    });
    await expect
      .element(page.getByText("Loading your navigation").first())
      .toBeInTheDocument();
    await expect.element(navLink("Dashboard")).toBeInTheDocument();
    await expect.element(navLink("Users")).not.toBeInTheDocument();

    shell.release();
    await expect.element(navLink("Users")).toBeInTheDocument();
    await expect
      .element(page.getByText("Loading your navigation").first())
      .not.toBeInTheDocument();
    await expect.element(navLink("Audit history")).not.toBeInTheDocument();
    await expect.element(navLink("KYC monitoring")).not.toBeInTheDocument();
    await expect.element(page.getByText("Support agent").first()).toBeVisible();
    expect(shell.requests).toEqual(["/api/v1/authentication/me/permissions"]);
  });

  it("offers a retry and hides Providers when the permissions endpoint is down", async () => {
    const shell = await renderShell([
      unavailable,
      unavailable,
      unavailable,
      { body: supportAgent, status: 200 },
    ]);

    await expect
      .element(page.getByText("Navigation may be out of date"))
      .toBeVisible();
    await expect.element(page.getByText(/Request ID: 0HN8:5/)).toBeVisible();
    await expect.element(navLink("Audit history")).toBeInTheDocument();
    await expect.element(navLink("Providers")).not.toBeInTheDocument();
    await expect.element(page.getByText("Users page")).toBeVisible();
    // One read plus the shared policy's two retries; no session action.
    expect(shell.requests).toHaveLength(3);
    expect(logout).not.toHaveBeenCalled();

    await page.getByRole("button", { name: "Retry" }).click();

    await expect
      .element(page.getByText("Navigation may be out of date"))
      .not.toBeInTheDocument();
    await expect.element(navLink("Audit history")).not.toBeInTheDocument();
    await expect.element(navLink("Users")).toBeInTheDocument();
  });

  it("keeps the session's last snapshot when a background recheck fails", async () => {
    const shell = await renderShell([
      { body: supportAgent, status: 200 },
      unavailable,
    ]);
    await expect.element(navLink("Users")).toBeInTheDocument();

    await invalidateCurrentPermissions(shell.queryClient);

    await expect
      .element(
        page.getByText(/rechecked, so the menu shows what it last confirmed/),
      )
      .toBeVisible();
    await expect.element(navLink("Users")).toBeInTheDocument();
    await expect.element(navLink("Audit history")).not.toBeInTheDocument();
    expect(logout).not.toHaveBeenCalled();
  });

  it("follows permissions granted and removed during the session", async () => {
    const shell = await renderShell([
      { body: supportAgent, status: 200 },
      {
        body: { ...supportAgent, permissions: ["audit.read", "users.read"] },
        status: 200,
      },
      {
        body: { ...supportAgent, permissions: [] },
        status: 200,
      },
    ]);
    await expect.element(navLink("Users")).toBeInTheDocument();
    await expect.element(navLink("Audit history")).not.toBeInTheDocument();

    await invalidateCurrentPermissions(shell.queryClient);
    await expect.element(navLink("Audit history")).toBeInTheDocument();

    await invalidateCurrentPermissions(shell.queryClient);
    await expect.element(navLink("Audit history")).not.toBeInTheDocument();
    await expect.element(navLink("Users")).not.toBeInTheDocument();
    // An eligible administrator with no permissions stays admitted.
    await expect.element(navLink("Dashboard")).toBeInTheDocument();
    await expect.element(page.getByText("Users page")).toBeVisible();
    expect(logout).not.toHaveBeenCalled();
  });

  it("invalidates export status after the applicable permission changes", async () => {
    const granted = {
      ...supportAgent,
      permissions: [...supportAgent.permissions, "audit.export"],
    };
    const shell = await renderShell([
      { body: granted, status: 200 },
      { body: supportAgent, status: 200 },
    ]);
    await expect.element(navLink("Users")).toBeInTheDocument();
    const key = exportKeys.detail("019abc00-0000-7000-8000-000000000099");
    shell.queryClient.setQueryData(key, { status: "Completed" });
    expect(shell.queryClient.getQueryState(key)?.isInvalidated).toBe(false);

    await invalidateCurrentPermissions(shell.queryClient);

    await vi.waitFor(() =>
      expect(shell.queryClient.getQueryState(key)?.isInvalidated).toBe(true),
    );
  });

  it("ends the session once when eligibility is revoked mid-session", async () => {
    const shell = await renderShell([
      { body: supportAgent, status: 200 },
      {
        body: { isAdminPortalEligible: false, permissions: [], roles: [] },
        status: 200,
      },
    ]);
    await expect.element(navLink("Users")).toBeInTheDocument();
    await expect.element(page.getByText("Users page")).toBeVisible();

    await invalidateCurrentPermissions(shell.queryClient);

    await expect
      .element(page.getByRole("heading", { name: "Admin access removed" }))
      .toBeVisible();
    await expect.element(page.getByText("Users page")).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("navigation", { name: "Admin navigation" }))
      .not.toBeInTheDocument();
    expect(logout).toHaveBeenCalledOnce();
    expect(logout).toHaveBeenCalledWith(
      expect.objectContaining({ reason: "admin_access_revoked" }),
    );
    // The cache is cleared before the redirect; nothing privileged returns.
    await vi.waitFor(() =>
      expect(
        shell.queryClient.getQueryData(authenticationKeys.currentPermissions()),
      ).toBeUndefined(),
    );
    await expect.element(page.getByText("Users page")).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("heading", { name: "Admin access removed" }))
      .toBeVisible();

    // Further answers or re-renders never start a second logout.
    await invalidateCurrentPermissions(shell.queryClient);
    await shell.screen.rerender(
      <ApiProvider
        apiClient={createBrowserApiClient({ baseUrl: "http://portal.test" })}
        queryClient={shell.queryClient}
      >
        <AdminLayoutShell>
          <p>Users page</p>
        </AdminLayoutShell>
      </ApiProvider>,
    );
    expect(logout).toHaveBeenCalledOnce();
    expect(termination.logoutFetch).toHaveBeenCalledOnce();
    expect(termination.redirect).toHaveBeenCalledOnce();
    expect(termination.redirect).toHaveBeenCalledWith(
      "/sign-in?notice=admin_access_revoked",
    );
  });

  it("hides privileged content and stops reading permissions once sign-out starts", async () => {
    const shell = await renderShell([{ body: supportAgent, status: 200 }]);
    await expect.element(navLink("Users")).toBeInTheDocument();

    await page.getByRole("button", { name: "Sign out" }).first().click();

    await expect.element(page.getByText("Signing you out…")).toBeVisible();
    await expect.element(page.getByText("Users page")).not.toBeInTheDocument();
    await expect
      .element(page.getByRole("navigation", { name: "Admin navigation" }))
      .not.toBeInTheDocument();
    await vi.waitFor(() =>
      expect(termination.redirect).toHaveBeenCalledWith("/sign-in"),
    );
    expect(termination.logoutFetch).toHaveBeenCalledOnce();
    expect(
      shell.queryClient.getQueryData(authenticationKeys.currentPermissions()),
    ).toBeUndefined();

    // Revalidation (session refresh, role change, focus) no longer reads.
    const reads = shell.requests.length;
    await invalidateCurrentPermissions(shell.queryClient);
    expect(shell.requests).toHaveLength(reads);
    await expect.element(page.getByText("Users page")).not.toBeInTheDocument();
  });

  it("never treats a malformed permissions answer as ineligible", async () => {
    await renderShell([{ body: { permissions: [], roles: [] }, status: 200 }]);

    await expect
      .element(page.getByText("Navigation may be out of date"))
      .toBeVisible();
    await expect.element(page.getByText("Users page")).toBeVisible();
    expect(logout).not.toHaveBeenCalled();
  });
});
