import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import {
  cursorPage,
  liveUrl,
  queryOf,
  renderWithApi,
  stubFetch,
  type Reply,
} from "@/test/cursor-live-harness";
import { ActiveUserAnalyticsLive } from "./active-user-analytics-live";

/*
 * Live active-user analytics (backend PR #116): the user list pages with
 * opaque cursors on `GET /api/v1/admin/users/active`, while the aggregate
 * counts keep coming from `GET /api/v1/admin/analytics/active-users`.
 */

vi.mock("next/navigation", async () =>
  (await import("@/test/cursor-live-harness")).navigationModule(
    "/analytics/active-users",
  ),
);

const USERS = "/api/v1/admin/users/active";
const ANALYTICS = "/api/v1/admin/analytics/active-users";

const activeUser = (index: number) => ({
  activityCount: index,
  appUserId: `app-${index}`,
  avatarUrl: null,
  email: `active${index}@example.com`,
  firstActivityAtUtc: "2026-11-24T08:00:00Z",
  fullName: `Active User ${index}`,
  lastActivityAtUtc: "2026-11-24T09:00:00Z",
  lastLoginAtUtc: null,
  stakeholderId: `stakeholder-${index}`,
});

function dayBefore(date: string): string {
  const day = new Date(`${date}T00:00:00Z`);
  day.setUTCDate(day.getUTCDate() - 1);
  return day.toISOString().slice(0, 10);
}

function analytics(search: URLSearchParams): Reply {
  const to = search.get("To")!;
  return {
    body: {
      dailyActiveUsers: 12,
      dailyToMonthlyPercentage: 27.5,
      from: search.get("From"),
      monthlyActiveUsers: 4321,
      reportingTimezone: "UTC",
      timeline: [
        { count: 7, date: dayBefore(to) },
        { count: 12, date: to },
      ],
      to,
      weeklyActiveUsers: 345,
    },
    status: 200,
  };
}

function users(search: URLSearchParams): Reply {
  switch (search.get("Cursor")) {
    case null:
      return cursorPage([activeUser(1)], "c2");
    case "c2":
      return cursorPage([activeUser(2)], "c3");
    case "c3":
      return cursorPage([activeUser(3)]);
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
    screen: renderWithApi(stub.fetch, <ActiveUserAnalyticsLive />),
  };
}

beforeEach(() => liveUrl.open(""));
afterEach(() => vi.restoreAllMocks());

describe("ActiveUserAnalyticsLive cursor pagination", () => {
  it("pages with backend cursors while aggregates stay authoritative", async () => {
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect.element(screen.getByText("Active User 1")).toBeVisible();
    const [first] = to(USERS);
    expect(Object.keys(queryOf(first)).sort()).toEqual(["Date", "Limit"]);
    expect(queryOf(first).Limit).toBe("20");
    await expect.element(screen.getByText("4,321")).toBeVisible();
    await expect.element(screen.getByText("345")).toBeVisible();

    const next = screen.getByRole("button", { name: "Next" });
    const previous = screen.getByRole("button", { name: "Previous" });
    await expect.element(previous).toBeDisabled();
    await next.click();
    await expect.element(screen.getByText("Active User 2")).toBeVisible();
    expect(queryOf(to(USERS).at(-1))).toEqual({
      Cursor: "c2",
      Date: queryOf(first).Date,
      Limit: "20",
    });
    await next.click();
    await expect.element(screen.getByText("Active User 3")).toBeVisible();
    await expect.element(next).toBeDisabled();

    // Aggregates are not replaced by the current page length.
    await expect.element(screen.getByText("4,321")).toBeVisible();
    expect(to(ANALYTICS)).toHaveLength(1);
    expect(to(USERS).some((c) => c.searchParams.has("Page"))).toBe(false);
    expect(to(USERS).some((c) => c.searchParams.has("PageSize"))).toBe(false);

    await previous.click();
    await expect.element(screen.getByText("Active User 2")).toBeVisible();
    expect(liveUrl.get()).toContain("cursor=c2");
  });

  it("follows browser back and forward and keeps the filters in the URL", async () => {
    const screen = await renderLive().screen;
    await expect.element(screen.getByText("Active User 1")).toBeVisible();

    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("Active User 2")).toBeVisible();
    expect(liveUrl.get()).toMatch(
      /^range=30d&selectedDate=\d{4}-\d{2}-\d{2}&cursor=c2$/,
    );

    liveUrl.back();
    await expect.element(screen.getByText("Active User 1")).toBeVisible();
    liveUrl.forward();
    await expect.element(screen.getByText("Active User 2")).toBeVisible();
  });

  it("resets the cursor when the reporting range or activity date changes", async () => {
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect.element(screen.getByText("Active User 1")).toBeVisible();
    const today = queryOf(to(USERS)[0]).Date!;

    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("Active User 2")).toBeVisible();
    await screen.getByRole("radio", { exact: true, name: "7d" }).click();
    await vi.waitFor(() => expect(liveUrl.get()).toMatch(/^range=7d&/));
    expect(liveUrl.get()).not.toContain("cursor");
    // The same date without a cursor is the cached first page.
    await expect.element(screen.getByText("Active User 1")).toBeVisible();

    await screen.getByRole("button", { name: "Next" }).click();
    await expect.element(screen.getByText("Active User 2")).toBeVisible();
    const label = new Intl.DateTimeFormat("en-GB", {
      day: "numeric",
      month: "short",
      timeZone: "UTC",
    }).format(new Date(`${dayBefore(today)}T00:00:00Z`));
    await screen
      .getByRole("button", { name: new RegExp(`^${label}:`) })
      .click();
    await vi.waitFor(() =>
      expect(queryOf(to(USERS).at(-1))).toEqual({
        Date: dayBefore(today),
        Limit: "20",
      }),
    );
    expect(liveUrl.get()).not.toContain("cursor");
  });

  it("returns a directly opened cursor to the first page", async () => {
    liveUrl.open("range=30d&cursor=c3");
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect.element(screen.getByText("Active User 3")).toBeVisible();
    await screen.getByRole("button", { name: "Previous" }).click();
    await expect.element(screen.getByText("Active User 1")).toBeVisible();
    expect(queryOf(to(USERS).at(-1)).Cursor).toBeUndefined();
  });

  it("recovers from a rejected cursor without retrying it", async () => {
    liveUrl.open("range=30d&cursor=stale");
    const { to, screen: pending } = renderLive();
    const screen = await pending;
    await expect
      .element(screen.getByText("Couldn't load this list"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    await expect.element(screen.getByText("Active User 1")).toBeVisible();
    expect(
      to(USERS).filter((c) => c.searchParams.get("Cursor") === "stale"),
    ).toHaveLength(1);
  });

  it("offers the first page after an empty continuation", async () => {
    liveUrl.open("range=30d&cursor=gone");
    const empty = await renderLive((search) =>
      search.get("Cursor") ? cursorPage([]) : cursorPage([activeUser(1)]),
    ).screen;
    await expect
      .element(empty.getByText("No results on this page"))
      .toBeVisible();
    await empty.getByRole("button", { name: "Back to first page" }).click();
    await expect.element(empty.getByText("Active User 1")).toBeVisible();
  });

  it("shows an empty first page without pagination controls", async () => {
    const screen = await renderLive(() => cursorPage([])).screen;
    await expect
      .element(screen.getByText("No active users on this UTC day"))
      .toBeVisible();
    expect(screen.getByRole("button", { name: "Next" }).query()).toBeNull();
  });
});
