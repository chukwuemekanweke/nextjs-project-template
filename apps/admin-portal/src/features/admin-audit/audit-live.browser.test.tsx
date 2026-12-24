import { createBrowserApiClient } from "@template/api-client/browser";
import { authenticationKeys } from "@template/api-react/authentication";
import {
  ApiProvider,
  createApiQueryClient,
} from "@template/api-react/query-client";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { liveUrl as url } from "@/test/cursor-live-harness";
import { AuditLive } from "./audit-live";

/*
 * Live audit history (CAF-FE-022) through the real browser API client:
 * only same-origin `fetch` is stubbed, so the test sees the exact BFF
 * requests the page sends. The URL is an in-memory history.
 */

vi.mock("next/navigation", async () =>
  (await import("@/test/cursor-live-harness")).navigationModule("/audit"),
);

const PATH = "/api/v1/admin/audit-logs";
const NOW = new Date("2026-11-30T12:00:00Z");
const GUID = "019abc00-0000-7000-8000-000000000004";
let activeQueryClient: ReturnType<typeof createApiQueryClient>;

type Reply = Readonly<{ status: number; body?: unknown }>;

const record = (index: number, overrides: Record<string, unknown> = {}) => ({
  action: "users.locked",
  actor: {
    displayName: `Administrator ${index}`,
    stakeholderId: null,
    userId: "019abc00-0000-7000-8000-000000000002",
  },
  actorTenantId: "019abc00-0000-7000-8000-000000000005",
  changes: {
    isAdministrativelyLocked: { current: true, previous: false },
    label: { current: "<b>not bold</b>", previous: null },
  },
  correlationId: `corr-${index}`,
  flowId: null,
  id: `019abc00-0000-7000-8000-${String(index).padStart(12, "0")}`,
  occurredAtUtc: "2026-11-24T16:02:00+00:00",
  reason: "Suspected account takeover",
  target: { displayName: `User ${index}`, id: GUID, type: "User" },
  targetTenantId: null,
  ...overrides,
});

const pageOf = (items: unknown[], nextCursor: string | null = null): Reply => ({
  body: { items, nextCursor },
  status: 200,
});

function stubFetch(reply: (search: URLSearchParams) => Reply) {
  const calls: URL[] = [];
  const fetch = vi.fn(async (input: RequestInfo | URL, init?: RequestInit) => {
    const request = new Request(input, init);
    const requestUrl = new URL(request.url);
    calls.push(requestUrl);
    const { body, status } = reply(requestUrl.searchParams);
    return new Response(body === undefined ? null : JSON.stringify(body), {
      headers: {
        "content-type":
          status >= 400 ? "application/problem+json" : "application/json",
      },
      status,
    });
  });
  return { calls, fetch };
}

function renderLive(
  fetch: typeof globalThis.fetch,
  permissions = ["audit.read", "audit.export"],
) {
  const apiClient = createBrowserApiClient({
    baseUrl: window.location.origin,
    fetch,
  });
  // The app's client, without retry delays (retry policy: api-react tests).
  const queryClient = createApiQueryClient();
  activeQueryClient = queryClient;
  queryClient.setDefaultOptions({
    ...queryClient.getDefaultOptions(),
    queries: { ...queryClient.getDefaultOptions().queries, retry: false },
  });
  queryClient.setQueryData(authenticationKeys.currentPermissions(), {
    isAdminPortalEligible: true,
    permissions,
    roles: [],
  });
  return render(
    <ApiProvider apiClient={apiClient} queryClient={queryClient}>
      <AuditLive now={NOW} />
    </ApiProvider>,
  );
}

const params = (call: URL | undefined) =>
  Object.fromEntries(call?.searchParams ?? []);

beforeEach(() => url.open(""));
afterEach(() => vi.restoreAllMocks());

describe("AuditLive", () => {
  it("loads the first page for the default period and shows backend records", async () => {
    const { calls, fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch);

    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    expect(calls).toHaveLength(1);
    expect(calls[0]!.pathname).toBe(PATH);
    expect(params(calls[0])).toEqual({
      FromUtc: "2026-11-01T00:00:00.000Z",
      Limit: "20",
      ToUtc: "2026-12-01T00:00:00.000Z",
    });
    await expect
      .element(screen.getByRole("cell", { name: "Account locked" }))
      .toBeVisible();
    // Export is available but is never requested without confirmation.
    await expect
      .element(screen.getByRole("button", { name: "Export CSV" }))
      .toBeEnabled();
    expect(calls.some((call) => call.pathname.includes("export"))).toBe(false);
  });

  it("confirms one asynchronous export with the current filters", async () => {
    const sent: Request[] = [];
    const fetch = vi.fn(
      async (input: RequestInfo | URL, init?: RequestInit) => {
        const request = new Request(input, init);
        if (request.url.endsWith("/me/permissions")) {
          return Response.json({
            isAdminPortalEligible: true,
            permissions: ["audit.read", "audit.export"],
            roles: [],
          });
        }
        sent.push(request.clone());
        if (!request.url.endsWith("/export")) {
          return Response.json({ items: [record(1)], nextCursor: null });
        }
        if (sent.filter((call) => call.url.endsWith("/export")).length === 1) {
          throw new TypeError("Network failure");
        }
        return Response.json(
          { exportId: GUID, status: "Processing" },
          { status: 202 },
        );
      },
    );
    const screen = await renderLive(fetch);

    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    await screen.getByRole("button", { name: "Export CSV" }).click();
    const dialog = screen.getByRole("dialog", {
      name: "Export filtered audit history?",
    });
    await expect.element(dialog).toBeVisible();
    await dialog.getByRole("button", { name: "Request export" }).click();
    await expect.element(dialog.getByRole("alert")).toBeVisible();
    url.open("q=updated");
    await dialog.getByRole("button", { name: "Request export" }).click();
    await expect
      .element(screen.getByRole("link", { name: "View export status" }))
      .toHaveAttribute("href", `/exports/${GUID}`);

    const exports = sent.filter((call) => call.url.endsWith("/export"));
    expect(exports).toHaveLength(2);
    expect(new URL(exports[0]!.url).pathname).toBe(`${PATH}/export`);
    expect(exports[0]!.headers.get("Idempotency-Key")).toMatch(
      /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i,
    );
    expect(exports[1]!.headers.get("Idempotency-Key")).toBe(
      exports[0]!.headers.get("Idempotency-Key"),
    );
    const body = await exports[0]!.json();
    expect(await exports[1]!.json()).toEqual(body);
    expect(body).toEqual({
      fromUtc: "2026-11-01T00:00:00.000Z",
      toUtc: "2026-12-01T00:00:00.000Z",
    });
  });

  it("keeps audit history available without exposing export to read-only administrators", async () => {
    const { fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch, ["audit.read"]);
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Export CSV" }))
      .not.toBeInTheDocument();
  });

  it("opens a record's details and renders changed values as text", async () => {
    const { fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch);

    await screen.getByRole("button", { name: "Details" }).click();
    const dialog = screen.getByRole("dialog");
    await expect.element(dialog.getByText("corr-1")).toBeVisible();
    await expect
      .element(dialog.getByText("Global (not tenant-scoped)"))
      .toBeVisible();
    await expect
      .element(dialog.getByText('"<b>not bold</b>"', { exact: true }))
      .toBeVisible();
    expect(document.querySelector("[role=dialog] b")).toBeNull();
    await expect
      .element(dialog.getByText("false", { exact: true }))
      .toBeVisible();
  });

  it("uses the backend cursor, returns to the prior cursor and resets on filters", async () => {
    const items = Array.from({ length: 20 }, (_, index) => record(index + 1));
    const { calls, fetch } = stubFetch((search) =>
      search.get("Cursor") === "opaque-2"
        ? pageOf([record(21)])
        : pageOf(items, "opaque-2"),
    );
    const screen = await renderLive(fetch);

    await expect.element(screen.getByText("Administrator 20")).toBeVisible();
    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("Administrator 21")).toBeVisible();
    expect(params(calls.at(-1)).Cursor).toBe("opaque-2");
    expect(url.get()).toBe("cursor=opaque-2");

    await screen.getByRole("button", { name: "Previous" }).click();
    await expect.element(screen.getByText("Administrator 20")).toBeVisible();
    expect(url.get()).toBe("");

    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("Administrator 21")).toBeVisible();

    await screen.getByLabelText("Action").selectOptions("users.roles.assigned");
    await vi.waitFor(() =>
      expect(params(calls.at(-1))).toMatchObject({
        Action: "users.roles.assigned",
        Limit: "20",
      }),
    );
    expect(url.get()).toBe("action=users.roles.assigned");
  });

  it("disables Next on the final page and follows browser back and forward", async () => {
    const { calls, fetch } = stubFetch((search) =>
      search.get("Cursor") === "opaque-2"
        ? pageOf([record(21)])
        : pageOf([record(1)], "opaque-2"),
    );
    const screen = await renderLive(fetch);
    const next = screen.getByRole("button", { name: "Next" });
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Previous" }))
      .toBeDisabled();

    await next.click();
    await expect.element(screen.getByText("Administrator 21")).toBeVisible();
    await expect.element(next).toBeDisabled();
    expect(calls.some((call) => call.searchParams.has("Page"))).toBe(false);
    expect(calls.some((call) => call.searchParams.has("PageSize"))).toBe(false);

    url.back();
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    url.forward();
    await expect.element(screen.getByText("Administrator 21")).toBeVisible();
  });

  it("returns a directly opened cursor to the first page", async () => {
    url.open("action=users.locked&cursor=opaque-9");
    const { calls, fetch } = stubFetch((search) =>
      search.get("Cursor") ? pageOf([record(9)]) : pageOf([record(1)]),
    );
    const screen = await renderLive(fetch);
    await expect.element(screen.getByText("Administrator 9")).toBeVisible();
    expect(params(calls[0])).toMatchObject({
      Action: "users.locked",
      Cursor: "opaque-9",
      Limit: "20",
    });

    await screen.getByRole("button", { name: "Previous" }).click();
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    expect(params(calls.at(-1)).Cursor).toBeUndefined();
    expect(url.get()).toBe("action=users.locked");
  });

  it("recovers from a rejected cursor without retrying it", async () => {
    url.open("cursor=stale");
    const { calls, fetch } = stubFetch((search) =>
      search.get("Cursor")
        ? { body: { detail: "The cursor is invalid." }, status: 400 }
        : pageOf([record(1)]),
    );
    const screen = await renderLive(fetch);
    await screen.getByRole("button", { name: "Back to first page" }).click();
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    expect(url.get()).toBe("");
    expect(
      calls.filter((call) => call.searchParams.get("Cursor") === "stale"),
    ).toHaveLength(1);
  });

  it("offers the first page after an empty continuation", async () => {
    url.open("cursor=gone");
    const { fetch } = stubFetch((search) =>
      search.get("Cursor") ? pageOf([]) : pageOf([record(1)]),
    );
    const screen = await renderLive(fetch);
    await expect
      .element(screen.getByText("No results on this page"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
  });

  it("debounces search and sends only the settled value", async () => {
    const { calls, fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch);
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();

    await userEvent.type(
      screen.getByLabelText("Search audit history"),
      "takeover",
    );
    await vi.waitFor(() =>
      expect(params(calls.at(-1)).Search).toBe("takeover"),
    );
    expect(
      calls.filter((call) => call.searchParams.has("Search")),
    ).toHaveLength(1);
  });

  it("normalizes surrounding whitespace without disabling export", async () => {
    const { calls, fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch);
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();

    const search = screen.getByLabelText("Search audit history");
    await search.fill("  takeover  ");
    await vi.waitFor(() => expect(url.get()).toBe("q=takeover"));
    expect(params(calls.at(-1)).Search).toBe("takeover");
    await expect
      .element(screen.getByRole("button", { name: "Export CSV" }))
      .toBeEnabled();

    await search.fill("   ");
    await vi.waitFor(() => expect(url.get()).toBe(""));
    await expect
      .element(screen.getByRole("button", { name: "Export CSV" }))
      .toBeEnabled();
  });

  it("clears search and other filters while a debounce is pending", async () => {
    const { calls, fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch);
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    await screen.getByLabelText("Action").selectOptions("users.roles.assigned");
    await vi.waitFor(() =>
      expect(url.get()).toBe("action=users.roles.assigned"),
    );

    await screen.getByLabelText("Search audit history").fill("pending");
    await screen.getByRole("button", { name: "Clear filters" }).click();
    await vi.waitFor(() => expect(url.get()).toBe(""));
    await expect
      .element(screen.getByLabelText("Search audit history"))
      .toHaveValue("");
    await new Promise((resolve) => window.setTimeout(resolve, 500));
    expect(url.get()).toBe("");
    expect(
      calls.some((call) => call.searchParams.get("Search") === "pending"),
    ).toBe(false);
  });

  it("applies another filter with the latest draft search and restores history", async () => {
    url.open("q=first");
    const { calls, fetch } = stubFetch(() => pageOf([record(1)], "opaque-2"));
    const screen = await renderLive(fetch);
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    await screen.getByRole("button", { name: "Next" }).click();
    await vi.waitFor(() => expect(url.get()).toContain("cursor=opaque-2"));
    const search = screen.getByLabelText("Search audit history");
    await search.fill("latest");
    await screen.getByLabelText("Action").selectOptions("users.roles.assigned");
    await vi.waitFor(() => {
      const current = new URLSearchParams(url.get());
      expect(current.get("q")).toBe("latest");
      expect(current.get("action")).toBe("users.roles.assigned");
      expect(current.has("cursor")).toBe(false);
    });
    expect(params(calls.at(-1))).toMatchObject({
      Action: "users.roles.assigned",
      Search: "latest",
    });

    url.back();
    await expect.element(search).toHaveValue("first");
    url.forward();
    await expect.element(search).toHaveValue("latest");
  });

  it("dismisses an export confirmation after confirmed permission revocation", async () => {
    const { fetch } = stubFetch(() => pageOf([record(1)]));
    const screen = await renderLive(fetch);
    await expect.element(screen.getByText("Administrator 1")).toBeVisible();
    await screen.getByRole("button", { name: "Export CSV" }).click();
    await expect
      .element(
        screen.getByRole("dialog", { name: "Export filtered audit history?" }),
      )
      .toBeVisible();

    activeQueryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: ["audit.read"],
      roles: [],
    });
    await expect
      .element(
        screen.getByRole("dialog", { name: "Export filtered audit history?" }),
      )
      .not.toBeInTheDocument();

    activeQueryClient.setQueryData(authenticationKeys.currentPermissions(), {
      isAdminPortalEligible: true,
      permissions: ["audit.read", "audit.export"],
      roles: [],
    });
    await expect
      .element(screen.getByRole("button", { name: "Export CSV" }))
      .toBeEnabled();
    await expect
      .element(
        screen.getByRole("dialog", { name: "Export filtered audit history?" }),
      )
      .not.toBeInTheDocument();
  });

  it("applies a custom range with the end day included", async () => {
    url.open("range=custom&from=2024-02-28&to=2024-02-29");
    const { calls, fetch } = stubFetch(() => pageOf([]));
    const screen = await renderLive(fetch);

    await expect
      .element(screen.getByText("No matching audit records"))
      .toBeVisible();
    expect(params(calls[0])).toMatchObject({
      FromUtc: "2024-02-28T00:00:00.000Z",
      ToUtc: "2024-03-01T00:00:00.000Z",
    });
  });

  it("does not request invalid identifier filters and explains why", async () => {
    url.open("actor=not-a-guid");
    const { calls, fetch } = stubFetch(() => pageOf([]));
    const screen = await renderLive(fetch);

    await expect
      .element(screen.getByText("Fix these filters to load audit records"))
      .toBeVisible();
    expect(calls).toHaveLength(0);

    await screen.getByRole("button", { name: "Clear identifiers" }).click();
    await vi.waitFor(() => expect(calls).toHaveLength(1));
  });

  it("applies identifier filters from the form and clears all filters", async () => {
    const { calls, fetch } = stubFetch(() => pageOf([]));
    const screen = await renderLive(fetch);
    await expect
      .element(screen.getByText("No audit records yet"))
      .toBeVisible();

    await screen.getByRole("button", { name: "More filters" }).click();
    await screen.getByLabelText("Target tenant ID").fill(GUID);
    await screen.getByRole("button", { name: "Apply" }).click();
    await vi.waitFor(() => expect(params(calls.at(-1)).TenantId).toBe(GUID));
    await expect
      .element(screen.getByText("No matching audit records"))
      .toBeVisible();

    await screen.getByRole("button", { name: "Clear filters" }).click();
    await vi.waitFor(() => expect(url.get()).toBe(""));
    // Back to the unfiltered list (served from its cache entry).
    await expect
      .element(screen.getByText("No audit records yet"))
      .toBeVisible();
    await expect
      .element(screen.getByLabelText("Target tenant ID"))
      .toHaveValue("");
  });

  it("shows access denied for 403 instead of an empty history", async () => {
    const { fetch } = stubFetch(() => ({
      body: { code: "forbidden", status: 403, title: "Forbidden" },
      status: 403,
    }));
    const screen = await renderLive(fetch);

    await expect.element(screen.getByText(/audit\.read/)).toBeVisible();
    expect(screen.container.textContent).not.toContain("No audit records");
  });

  it("reports a rejected filter (400) with the backend's message", async () => {
    const { fetch } = stubFetch(() => ({
      body: {
        code: "validation_failed",
        errors: {
          Search: ["Search must contain between 2 and 100 characters."],
        },
        status: 400,
        title: "Validation failed",
      },
      status: 400,
    }));
    const screen = await renderLive(fetch);

    await expect
      .element(screen.getByText(/The audit filters were rejected/))
      .toBeVisible();
  });

  it("shows a server error with retry and never falls back to sample data", async () => {
    let fail = true;
    const { calls, fetch } = stubFetch(() =>
      fail
        ? { body: { status: 503, title: "Unavailable" }, status: 503 }
        : pageOf([record(7)]),
    );
    const screen = await renderLive(fetch);

    await expect
      .element(screen.getByText("Couldn't load this list"))
      .toBeVisible();
    expect(screen.container.textContent).not.toMatch(/demo|sample/i);

    fail = false;
    await screen.getByRole("button", { name: /retry|try again/i }).click();
    await expect.element(screen.getByText("Administrator 7")).toBeVisible();
    expect(calls).toHaveLength(2);
  });

  it("shows an unfamiliar action identifier verbatim", async () => {
    const { fetch } = stubFetch(() =>
      pageOf([record(1, { action: "workspaces.archived" })]),
    );
    const screen = await renderLive(fetch);

    await expect.element(screen.getByText("workspaces.archived")).toBeVisible();
  });
});
