import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cursorPage,
  liveUrl,
  queryOf,
  renderWithApi,
  stubFetch,
  type Reply,
} from "@/test/cursor-live-harness";
import { RegistrationAnalyticsLive } from "./registration-analytics-live";

/*
 * Live registration analytics (backend PR #116): registered users page with
 * opaque cursors on `GET /api/v1/admin/users/registrations`, while the
 * aggregate counts keep coming from `GET /api/v1/admin/analytics/registrations`.
 */

vi.mock("next/navigation", async () =>
  (await import("@/test/cursor-live-harness")).navigationModule(
    "/analytics/registrations",
  ),
);

const USERS = "/api/v1/admin/users/registrations";
const ANALYTICS = "/api/v1/admin/analytics/registrations";

const registered = (index: number) => ({
  appUserId: `app-${index}`,
  avatarUrl: null,
  email: `new${index}@example.com`,
  fullName: `New User ${index}`,
  lastLoginAtUtc: null,
  signUpTimestamp: "2026-11-24T08:00:00Z",
  stakeholderId: `stakeholder-${index}`,
});

function analytics(search: URLSearchParams): Reply {
  return {
    body: {
      allTimeCount: 98765,
      from: search.get("From"),
      percentageChange: 10,
      previousRegistrationCount: 1122,
      registrationCount: 1234,
      reportingTimezone: "UTC",
      timeline: [],
      to: search.get("To"),
    },
    status: 200,
  };
}

function users(search: URLSearchParams): Reply {
  switch (search.get("Cursor")) {
    case null:
      return cursorPage([registered(1)], "c2");
    case "c2":
      return cursorPage([registered(2)], "c3");
    case "c3":
      return cursorPage([registered(3)]);
    default:
      return { body: { title: "Invalid cursor." }, status: 400 };
  }
}

function renderLive(list: (search: URLSearchParams) => Reply = users) {
  const stub = stubFetch((requestUrl) =>
    requestUrl.pathname === ANALYTICS
      ? analytics(requestUrl.searchParams)
      : list(requestUrl.searchParams),
  );
  return {
    ...stub,
    screen: renderWithApi(stub.fetch, <RegistrationAnalyticsLive />),
  };
}

beforeEach(() => liveUrl.open(""));
afterEach(() => vi.restoreAllMocks());

describe("RegistrationAnalyticsLive cursor pagination", () => {
  it("pages with backend cursors while aggregates stay authoritative", async () => {
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect.element(screen.getByText("New User 1")).toBeVisible();
    const [first] = to(USERS);
    expect(Object.keys(queryOf(first)).sort()).toEqual(["From", "Limit", "To"]);
    expect(queryOf(first).Limit).toBe("20");
    await expect.element(screen.getByText("98,765")).toBeVisible();
    await expect.element(screen.getByText("1,234")).toBeVisible();

    const next = screen.getByRole("button", { name: "Next" });
    const previous = screen.getByRole("button", { name: "Previous" });
    await expect.element(previous).toBeDisabled();
    await next.click();
    await expect.element(screen.getByText("New User 2")).toBeVisible();
    expect(queryOf(to(USERS).at(-1))).toEqual({
      ...queryOf(first),
      Cursor: "c2",
    });
    await next.click();
    await expect.element(screen.getByText("New User 3")).toBeVisible();
    await expect.element(next).toBeDisabled();

    await expect.element(screen.getByText("98,765")).toBeVisible();
    expect(to(ANALYTICS)).toHaveLength(1);
    expect(to(USERS).some((c) => c.searchParams.has("Page"))).toBe(false);
    expect(to(USERS).some((c) => c.searchParams.has("PageSize"))).toBe(false);

    await previous.click();
    await expect.element(screen.getByText("New User 2")).toBeVisible();
    expect(liveUrl.get()).toMatch(/&cursor=c2$/);
  });

  it("follows browser back and forward and keeps the filters in the URL", async () => {
    const screen = await renderLive().screen;
    await expect.element(screen.getByText("New User 1")).toBeVisible();
    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("New User 2")).toBeVisible();
    expect(liveUrl.get()).toBe("range=30d&interval=day&cursor=c2");

    liveUrl.back();
    await expect.element(screen.getByText("New User 1")).toBeVisible();
    liveUrl.forward();
    await expect.element(screen.getByText("New User 2")).toBeVisible();
  });

  it("resets the cursor when the date range or interval changes", async () => {
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect.element(screen.getByText("New User 1")).toBeVisible();
    const thirtyDays = queryOf(to(USERS)[0]);

    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("New User 2")).toBeVisible();
    await screen
      .getByLabelText("Reporting period", { exact: true })
      .selectOptions("7d");
    await vi.waitFor(() => expect(liveUrl.get()).toBe("range=7d&interval=day"));
    await vi.waitFor(() => {
      const last = queryOf(to(USERS).at(-1));
      expect(last.Cursor).toBeUndefined();
      expect(last.From).not.toBe(thirtyDays.From);
    });

    await screen.getByRole("button", { name: "Next" }).click();
    await vi.waitFor(() =>
      expect(liveUrl.get()).toBe("range=7d&interval=day&cursor=c2"),
    );
    await screen.getByRole("radio", { name: "Week" }).click();
    await vi.waitFor(() =>
      expect(liveUrl.get()).toBe("range=7d&interval=week"),
    );
    await expect
      .element(screen.getByRole("button", { name: "Previous" }))
      .toBeDisabled();
  });

  it("returns a directly opened cursor to the first page", async () => {
    liveUrl.open("range=30d&interval=day&cursor=c3");
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect.element(screen.getByText("New User 3")).toBeVisible();
    await screen.getByRole("button", { name: "Previous" }).click();
    await expect.element(screen.getByText("New User 1")).toBeVisible();
    expect(queryOf(to(USERS).at(-1)).Cursor).toBeUndefined();
  });

  it("recovers from a rejected cursor without retrying it", async () => {
    liveUrl.open("range=30d&interval=day&cursor=stale");
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect
      .element(screen.getByText("Couldn't load this list"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    await expect.element(screen.getByText("New User 1")).toBeVisible();
    expect(
      to(USERS).filter((c) => c.searchParams.get("Cursor") === "stale"),
    ).toHaveLength(1);
  });

  it("offers the first page after an empty continuation", async () => {
    liveUrl.open("range=30d&interval=day&cursor=gone");
    const screen = await renderLive((search) =>
      search.get("Cursor") ? cursorPage([]) : cursorPage([registered(1)]),
    ).screen;
    await expect
      .element(screen.getByText("No results on this page"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    await expect.element(screen.getByText("New User 1")).toBeVisible();
  });

  it("shows an empty first page without pagination controls", async () => {
    const screen = await renderLive(() => cursorPage([])).screen;
    await expect
      .element(screen.getByText("No registrations in this period"))
      .toBeVisible();
    expect(screen.getByRole("button", { name: "Next" }).query()).toBeNull();
  });
});
