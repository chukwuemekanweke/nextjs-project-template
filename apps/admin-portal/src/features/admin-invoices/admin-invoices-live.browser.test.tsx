import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import {
  cursorPage,
  liveUrl as url,
  queryOf,
  renderWithApi,
  stubFetch,
  type Reply,
} from "@/test/cursor-live-harness";
import { AdminInvoicesLive } from "./admin-invoices-live";
import { fixtureInvoiceSummaryResponse } from "./invoices-api.preview.fixtures";

/*
 * The live invoice list through the real browser API client and an
 * in-memory URL history: search inputs keep focus while their values are
 * debounced into the URL, a pending search never loses another selection,
 * browser navigation restores committed searches, and a custom issue-date
 * range reaches the URL and the backend only through Apply.
 */

vi.mock("next/navigation", async () =>
  (await import("@/test/cursor-live-harness")).navigationModule("/invoices"),
);
vi.mock("@/config/env", () => ({
  branding: { portals: { admin: "Admin Portal" }, productName: "Template" },
}));

const PATH = "/api/v1/admin/invoices";
const DEBOUNCE_SETTLED_MS = 700;

const reply = (requestUrl: URL): Reply =>
  requestUrl.pathname === PATH
    ? cursorPage([fixtureInvoiceSummaryResponse()])
    : { body: [], status: 200 };

const pause = (ms: number) =>
  new Promise((resolve) => window.setTimeout(resolve, ms));

async function renderList() {
  const api = stubFetch(reply);
  const screen = await renderWithApi(api.fetch, <AdminInvoicesLive />);
  await vi.waitFor(() => expect(api.to(PATH).length).toBeGreaterThan(0));
  return { ...api, screen };
}

const lastQuery = (api: { to(path: string): URL[] }) =>
  queryOf(api.to(PATH).at(-1));

beforeEach(() => url.open(""));
afterEach(() => vi.restoreAllMocks());

describe("invoice search", () => {
  it.each([
    ["Search invoice numbers", "number", "Number", "INV", "-1"],
    ["Search customers", "customer", "Customer", "Ada", " Obi"],
  ])(
    "keeps focus in %s after the debounce and lets typing continue",
    async (label, param, backendParam, first, more) => {
      const api = await renderList();
      const input = api.screen.getByLabelText(label);
      const element = input.element() as HTMLInputElement;

      await input.fill(first);
      await vi.waitFor(() =>
        expect(new URLSearchParams(url.get()).get(param)).toBe(first),
      );
      await vi.waitFor(() => expect(lastQuery(api)[backendParam]).toBe(first));
      // Same element (never remounted), still focused, caret at the end.
      expect(input.element()).toBe(element);
      expect(document.activeElement).toBe(element);
      expect(element.selectionStart).toBe(first.length);

      // Typing continues after the request for the first value went out.
      await userEvent.keyboard(more);
      expect(element.value).toBe(`${first}${more}`);
      await vi.waitFor(() =>
        expect(new URLSearchParams(url.get()).get(param)).toBe(
          `${first}${more}`,
        ),
      );
      await vi.waitFor(() =>
        expect(lastQuery(api)[backendParam]).toBe(`${first}${more}`.trim()),
      );
      expect(input.element()).toBe(element);
      expect(document.activeElement).toBe(element);
    },
  );

  it("keeps both values when another filter changes while a search is pending", async () => {
    const api = await renderList();
    const number = api.screen.getByLabelText("Search invoice numbers");
    await number.fill("INV");
    await api.screen.getByLabelText("Status").selectOptions("Paid");

    await vi.waitFor(() =>
      expect(Object.fromEntries(new URLSearchParams(url.get()))).toEqual({
        number: "INV",
        status: "Paid",
      }),
    );
    await pause(DEBOUNCE_SETTLED_MS);
    expect(Object.fromEntries(new URLSearchParams(url.get()))).toEqual({
      number: "INV",
      status: "Paid",
    });
    expect(lastQuery(api)).toMatchObject({ Number: "INV", Status: "Paid" });
    expect((number.element() as HTMLInputElement).value).toBe("INV");
  });

  it("keeps a selection made before the search debounce fires", async () => {
    const api = await renderList();
    await api.screen.getByLabelText("Search customers").fill("Ada");
    await api.screen
      .getByLabelText("Source")
      .selectOptions("SubscriptionRenewal");
    await pause(DEBOUNCE_SETTLED_MS);
    expect(Object.fromEntries(new URLSearchParams(url.get()))).toEqual({
      customer: "Ada",
      source: "SubscriptionRenewal",
    });
  });

  it("restores committed searches on back and forward", async () => {
    url.open("number=INV-A");
    const api = await renderList();
    const number = api.screen.getByLabelText("Search invoice numbers");
    const customer = api.screen.getByLabelText("Search customers");
    await expect.element(number).toHaveValue("INV-A");

    url.push("/invoices?number=INV-B&customer=Ada");
    await expect.element(number).toHaveValue("INV-B");
    await expect.element(customer).toHaveValue("Ada");

    url.back();
    await expect.element(number).toHaveValue("INV-A");
    await expect.element(customer).toHaveValue("");
    await pause(DEBOUNCE_SETTLED_MS);
    expect(url.get()).toBe("number=INV-A");
    expect(lastQuery(api)).toMatchObject({ Number: "INV-A" });
    expect(lastQuery(api)).not.toHaveProperty("Customer");

    url.forward();
    await expect.element(number).toHaveValue("INV-B");
    await expect.element(customer).toHaveValue("Ada");
    await vi.waitFor(() =>
      expect(lastQuery(api)).toMatchObject({
        Customer: "Ada",
        Number: "INV-B",
      }),
    );
  });

  it("drops a pending search when browser navigation changes the URL", async () => {
    url.open("");
    const api = await renderList();
    url.push("/invoices?number=INV-A");
    const number = api.screen.getByLabelText("Search invoice numbers");
    await expect.element(number).toHaveValue("INV-A");

    await number.fill("INV-AZ");
    url.back();
    await expect.element(number).toHaveValue("");
    await pause(DEBOUNCE_SETTLED_MS);
    expect(url.get()).toBe("");
  });
});

describe("custom issue-date range", () => {
  const FROM = "Issue date from (UTC)";
  const TO = "Issue date to (UTC), included";

  it("edits incomplete and reversed ranges locally and applies only a valid one", async () => {
    url.open("issued=7d");
    const api = await renderList();
    const requests = () => api.to(PATH).length;
    await api.screen
      .getByLabelText("Issue date:", { exact: true })
      .selectOptions("custom");

    // Choosing Custom commits nothing: the 7-day range stays in force.
    const from = api.screen.getByLabelText(FROM);
    const to = api.screen.getByLabelText(TO);
    await expect.element(from).toHaveValue("");
    await expect.element(to).toHaveValue("");
    expect(url.get()).toBe("issued=7d");
    const before = requests();

    const apply = api.screen.getByRole("button", { name: "Apply" });
    await apply.click();
    await expect
      .element(api.screen.getByText("Choose both a start and an end date."))
      .toBeVisible();

    await from.fill("2026-10-31");
    await apply.click();
    await expect
      .element(api.screen.getByText("Choose both a start and an end date."))
      .toBeVisible();

    await to.fill("2026-10-01");
    await expect
      .element(
        api.screen.getByText(
          "The start date must be on or before the end date.",
        ),
      )
      .toBeVisible();
    await expect.element(from).toHaveAttribute("aria-invalid", "true");
    await apply.click();
    await pause(DEBOUNCE_SETTLED_MS);
    // Nothing invalid reached the URL or the backend; no default was put in.
    expect(url.get()).toBe("issued=7d");
    expect(requests()).toBe(before);
    await expect.element(from).toHaveValue("2026-10-31");
    await expect.element(to).toHaveValue("2026-10-01");

    // Fix both boundaries and apply.
    await from.fill("2026-10-01");
    await to.fill("2026-10-31");
    await apply.click();
    await vi.waitFor(() =>
      expect(url.get()).toBe("from=2026-10-01&issued=custom&to=2026-10-31"),
    );
    await vi.waitFor(() =>
      expect(lastQuery(api)).toMatchObject({
        IssuedFromUtc: "2026-10-01T00:00:00Z",
        IssuedToUtc: "2026-11-01T00:00:00.000Z",
      }),
    );
    expect(lastQuery(api)).not.toHaveProperty("Cursor");
  });

  it("keeps the applied range while dates are cleared, until another valid range is applied", async () => {
    url.open("issued=custom&from=2026-10-01&to=2026-10-31");
    const api = await renderList();
    const from = api.screen.getByLabelText(FROM);
    const to = api.screen.getByLabelText(TO);
    // Restored from the URL.
    await expect.element(from).toHaveValue("2026-10-01");
    await expect.element(to).toHaveValue("2026-10-31");
    expect(lastQuery(api)).toMatchObject({
      IssuedFromUtc: "2026-10-01T00:00:00Z",
      IssuedToUtc: "2026-11-01T00:00:00.000Z",
    });
    const before = api.to(PATH).length;

    await from.fill("");
    await to.fill("");
    await pause(DEBOUNCE_SETTLED_MS);
    await expect.element(from).toHaveValue("");
    expect(url.get()).toBe("issued=custom&from=2026-10-01&to=2026-10-31");
    expect(api.to(PATH).length).toBe(before);

    await from.fill("2026-11-02");
    await to.fill("2026-11-03");
    await api.screen.getByRole("button", { name: "Apply" }).click();
    await vi.waitFor(() =>
      expect(lastQuery(api)).toMatchObject({
        IssuedFromUtc: "2026-11-02T00:00:00Z",
        IssuedToUtc: "2026-11-04T00:00:00.000Z",
      }),
    );
  });

  it("returns to Any time without dates", async () => {
    url.open("issued=custom&from=2026-10-01&to=2026-10-31");
    const api = await renderList();
    await api.screen
      .getByLabelText("Issue date:", { exact: true })
      .selectOptions("");
    await vi.waitFor(() => expect(url.get()).toBe(""));
    await vi.waitFor(() =>
      expect(lastQuery(api)).not.toHaveProperty("IssuedFromUtc"),
    );
    expect(document.querySelector('input[type="date"]')).toBeNull();
  });

  it("does not apply to drafts and restores the range for other statuses", async () => {
    url.open("issued=custom&from=2026-10-01&to=2026-10-31");
    const api = await renderList();
    await api.screen.getByLabelText("Status").selectOptions("Draft");

    await vi.waitFor(() =>
      expect(lastQuery(api)).toMatchObject({ Status: "Draft" }),
    );
    expect(lastQuery(api)).not.toHaveProperty("IssuedFromUtc");
    expect(lastQuery(api)).not.toHaveProperty("IssuedToUtc");
    // The choice is kept in the URL; the control is inert and says why.
    expect(new URLSearchParams(url.get()).get("issued")).toBe("custom");
    await expect
      .element(api.screen.getByLabelText("Issue date:", { exact: true }))
      .toBeDisabled();
    await expect
      .element(api.screen.getByLabelText("Issue date:", { exact: true }))
      .toHaveDisplayValue("Not applicable to drafts");
    expect(document.querySelector('input[type="date"]')).toBeNull();

    await api.screen.getByLabelText("Status").selectOptions("Paid");
    await vi.waitFor(() =>
      expect(lastQuery(api)).toMatchObject({
        IssuedFromUtc: "2026-10-01T00:00:00Z",
        Status: "Paid",
      }),
    );
    await expect
      .element(api.screen.getByLabelText(FROM))
      .toHaveValue("2026-10-01");
  });
});
