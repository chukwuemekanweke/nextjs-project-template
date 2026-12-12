import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cursorPage,
  liveUrl,
  queryOf,
  renderWithApi,
  stubFetch,
  type Reply,
} from "@/test/cursor-live-harness";
import { AdminUsersLive } from "./admin-users-live";

/*
 * Live user management list on `GET /api/v1/admin/users` (backend PR #116):
 * opaque cursor navigation through the real browser API client.
 */

vi.mock("next/navigation", async () =>
  (await import("@/test/cursor-live-harness")).navigationModule("/users"),
);
vi.mock("@/lib/api", () => ({ browserApi: {} }));

const PATH = "/api/v1/admin/users";

const user = (index: number) => ({
  createdAtUtc: "2026-11-01T10:00:00Z",
  email: `user${index}@example.com`,
  emailConfirmed: true,
  isAdministrativelyLocked: false,
  kyc: null,
  roles: [],
  stakeholder: {
    avatarUrl: null,
    firstName: "User",
    isVerified: true,
    lastName: String(index),
    stakeholderId: `stakeholder-${index}`,
    tenantId: "tenant-1",
  },
  temporaryLockoutEndUtc: null,
  userId: `user-${index}`,
});

/** First page → `c2` → `c3` (final). Anything else is rejected. */
function threePages(search: URLSearchParams): Reply {
  switch (search.get("Cursor")) {
    case null:
      return cursorPage([user(1)], "c2");
    case "c2":
      return cursorPage([user(2)], "c3");
    case "c3":
      return cursorPage([user(3)]);
    default:
      return { body: { title: "Invalid cursor." }, status: 400 };
  }
}

function renderLive(reply: (search: URLSearchParams) => Reply = threePages) {
  const stub = stubFetch((requestUrl) => reply(requestUrl.searchParams));
  return { ...stub, screen: renderWithApi(stub.fetch, <AdminUsersLive />) };
}

const visible =
  (screen: Awaited<ReturnType<typeof renderLive>["screen"]>) =>
  (text: string) =>
    expect.element(screen.getByText(text)).toBeVisible();

beforeEach(() => liveUrl.open(""));
afterEach(() => vi.restoreAllMocks());

describe("AdminUsersLive cursor pagination", () => {
  it("requests the first page without a cursor and with limit 25 only", async () => {
    const { calls, screen } = renderLive();
    await visible(await screen)("user1@example.com");
    expect(calls).toHaveLength(1);
    expect(calls[0]!.pathname).toBe(PATH);
    expect(queryOf(calls[0])).toEqual({ Limit: "25" });
  });

  it("follows the returned cursor instead of repeating the first page", async () => {
    const { calls, screen: pending } = renderLive();
    const screen = await pending;
    const see = visible(screen);
    await see("user1@example.com");
    const previous = screen.getByRole("button", { name: "Previous" });
    const next = screen.getByRole("button", { name: "Next" });
    await expect.element(previous).toBeDisabled();

    await next.click();
    await see("user2@example.com");
    expect(queryOf(calls.at(-1))).toEqual({ Cursor: "c2", Limit: "25" });
    expect(liveUrl.get()).toBe("cursor=c2");

    await next.click();
    await see("user3@example.com");
    expect(queryOf(calls.at(-1))).toEqual({ Cursor: "c3", Limit: "25" });
    await expect.element(next).toBeDisabled();
    expect(calls.some((call) => call.searchParams.has("Page"))).toBe(false);
    expect(calls.some((call) => call.searchParams.has("PageSize"))).toBe(false);

    // Previous returns to the cursor that led here, not to the first page.
    await previous.click();
    await see("user2@example.com");
    expect(liveUrl.get()).toBe("cursor=c2");
    await previous.click();
    await see("user1@example.com");
    expect(liveUrl.get()).toBe("");
    await expect.element(previous).toBeDisabled();
  });

  it("follows browser back and forward through the URL", async () => {
    const screen = await renderLive().screen;
    const see = visible(screen);
    await see("user1@example.com");
    await screen.getByRole("button", { name: "Next" }).click();
    await see("user2@example.com");

    liveUrl.back();
    await see("user1@example.com");
    liveUrl.forward();
    await see("user2@example.com");
    await screen.getByRole("button", { name: "Previous" }).click();
    await see("user1@example.com");
  });

  it("returns a directly opened cursor to the first page", async () => {
    liveUrl.open("cursor=c3");
    const { calls, screen: pending } = renderLive();
    const screen = await pending;
    await visible(screen)("user3@example.com");
    expect(queryOf(calls[0])).toEqual({ Cursor: "c3", Limit: "25" });

    await screen.getByRole("button", { name: "Previous" }).click();
    await visible(screen)("user1@example.com");
    expect(queryOf(calls.at(-1))).toEqual({ Limit: "25" });
  });

  it("resets the cursor when the search or status filter changes", async () => {
    const { calls, screen: pending } = renderLive();
    const screen = await pending;
    await visible(screen)("user1@example.com");
    await screen.getByRole("button", { name: "Next" }).click();
    await visible(screen)("user2@example.com");

    await screen.getByLabelText("Search users").fill("ada");
    await vi.waitFor(() =>
      expect(queryOf(calls.at(-1))).toEqual({ Limit: "25", Search: "ada" }),
    );
    expect(liveUrl.get()).toBe("q=ada");

    await screen.getByRole("button", { name: "Next" }).click();
    await vi.waitFor(() => expect(liveUrl.get()).toBe("q=ada&cursor=c2"));
    await screen.getByLabelText("Status").selectOptions("locked");
    await vi.waitFor(() =>
      expect(queryOf(calls.at(-1))).toEqual({
        IsLocked: "true",
        Limit: "25",
        Search: "ada",
      }),
    );
    expect(liveUrl.get()).toBe("q=ada&status=locked");
    await expect
      .element(screen.getByRole("button", { name: "Previous" }))
      .toBeDisabled();
  });

  it("shows an empty first page without pagination controls", async () => {
    const screen = await renderLive(() => cursorPage([])).screen;
    await expect.element(screen.getByText("No users yet")).toBeVisible();
    expect(screen.getByRole("button", { name: "Next" }).query()).toBeNull();
    expect(
      screen.getByRole("button", { name: "Back to first page" }).query(),
    ).toBeNull();
  });

  it("offers the first page after an empty continuation", async () => {
    liveUrl.open("cursor=gone");
    const { calls, screen: pending } = renderLive((search) =>
      search.get("Cursor") ? cursorPage([]) : cursorPage([user(1)], "c2"),
    );
    const screen = await pending;
    await expect
      .element(screen.getByText("No results on this page"))
      .toBeVisible();
    await expect
      .element(screen.getByRole("button", { name: "Next" }))
      .toBeDisabled();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    await visible(screen)("user1@example.com");
    expect(queryOf(calls.at(-1))).toEqual({ Limit: "25" });
  });

  it("recovers from a rejected cursor without retrying it", async () => {
    liveUrl.open("cursor=stale");
    const { calls, screen: pending } = renderLive();
    const screen = await pending;
    await expect
      .element(screen.getByText("Couldn't load this list"))
      .toBeVisible();
    expect(calls).toHaveLength(1);

    await screen.getByRole("button", { name: "Back to first page" }).click();
    await visible(screen)("user1@example.com");
    expect(queryOf(calls.at(-1))).toEqual({ Limit: "25" });
    expect(
      calls.filter((c) => c.searchParams.get("Cursor") === "stale"),
    ).toHaveLength(1);
  });

  it("keeps a first-page error to retry only", async () => {
    const screen = await renderLive(() => ({ status: 500 })).screen;
    await expect
      .element(screen.getByText("Couldn't load this list"))
      .toBeVisible();
    expect(
      screen.getByRole("button", { name: "Back to first page" }).query(),
    ).toBeNull();
  });

  it("shows access denied for a 403 and no pagination", async () => {
    const screen = await renderLive(() => ({
      body: { title: "Forbidden" },
      status: 403,
    })).screen;
    await expect
      .element(screen.getByText("You don't have access to this page"))
      .toBeVisible();
    expect(screen.getByRole("button", { name: "Next" }).query()).toBeNull();
  });
});
