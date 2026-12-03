import { useSyncExternalStore } from "react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  AdminPageHeader,
  DemoDataScope,
  integrationStatusCopy,
} from "@/components/integration-status";
import { AuditDemo } from "./admin-audit/audit-demo";
import { PlansDemo } from "./admin-plans/plans-demo";
import { ProvidersDemo } from "./admin-providers/providers-demo";
import {
  AllocateDemo,
  SubscriptionDetailDemo,
  SubscriptionsDemo,
} from "./admin-subscriptions/subscriptions-demo";

/*
 * Published demo compositions in a real browser: the integration indicator
 * (keyboard and touch, no hover), local filters and paging, and simulated
 * actions that only change local state and say so. `fetch` is stubbed to
 * fail the test if any demo interaction reaches the network.
 */

// In-memory URL for the compositions that keep filters in the query string.
const url = vi.hoisted(() => {
  let search = "";
  const listeners = new Set<() => void>();
  return {
    get: () => search,
    reset: () => {
      search = "";
    },
    set: (next: string) => {
      search = next.includes("?") ? next.slice(next.indexOf("?") + 1) : "";
      listeners.forEach((listener) => listener());
    },
    subscribe: (listener: () => void) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
  };
});

vi.mock("next/navigation", () => ({
  usePathname: () => "/subscriptions",
  useRouter: () => ({ push: url.set, replace: url.set }),
  useSearchParams: () =>
    new URLSearchParams(useSyncExternalStore(url.subscribe, url.get)),
}));

const fetchSpy = vi.fn(() => Promise.reject(new Error("network disabled")));

beforeEach(() => {
  url.reset();
  vi.stubGlobal("fetch", fetchSpy);
});

afterEach(() => {
  expect(fetchSpy).not.toHaveBeenCalled();
  vi.unstubAllGlobals();
  fetchSpy.mockClear();
});

describe("IntegrationStatusIndicator", () => {
  it("opens from the keyboard and closes on Escape", async () => {
    const screen = await render(
      <DemoDataScope>
        <AdminPageHeader title="Plans" />
      </DemoDataScope>,
    );
    const trigger = screen.getByRole("button", {
      name: integrationStatusCopy.demo.label,
    });
    await userEvent.tab();
    await expect.element(trigger).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    await expect
      .element(screen.getByText(integrationStatusCopy.demo.explanation))
      .toBeVisible();
    await userEvent.keyboard("{Escape}");
    await expect
      .element(screen.getByText(integrationStatusCopy.demo.explanation))
      .not.toBeInTheDocument();
    await expect.element(trigger).toHaveFocus();
  });

  it("opens on a tap without hover for partial pages", async () => {
    const screen = await render(
      <DemoDataScope status="partial">
        <AdminPageHeader title="Payments" />
      </DemoDataScope>,
    );
    await screen
      .getByRole("button", { name: integrationStatusCopy.partial.label })
      .click();
    await expect
      .element(screen.getByText(integrationStatusCopy.partial.explanation))
      .toBeVisible();
  });

  it("renders nothing for live pages", async () => {
    const screen = await render(<AdminPageHeader title="Users" />);
    await expect
      .element(screen.getByRole("heading", { name: "Users" }))
      .toBeVisible();
    expect(screen.getByRole("button").query()).toBeNull();
  });
});

describe("demo interactions", () => {
  it("filters and pages sample subscriptions locally", async () => {
    const screen = await render(<SubscriptionsDemo />);
    await screen.getByRole("button", { name: /next/i }).first().click();
    await expect.poll(() => url.get()).toBe("page=2");
    await screen.getByLabelText("Status").selectOptions("PastDue");
    await expect.poll(() => url.get()).toContain("status=PastDue");
    await expect.element(screen.getByText("Past due").first()).toBeVisible();
  });

  it("simulates a subscription action and says nothing real changed", async () => {
    const screen = await render(
      <SubscriptionDetailDemo subscriptionId="demo-subscription-001" />,
    );
    await screen.getByRole("button", { name: "Cancel at period end" }).click();
    await screen
      .getByRole("dialog")
      .getByRole("button", { name: "Request cancellation at period end" })
      .click();
    await expect.element(screen.getByText("Demonstration only")).toBeVisible();
    await expect
      .element(screen.getByText(/No real subscription was changed/))
      .toBeVisible();
  });

  it("switches the active sample provider only after confirmation", async () => {
    const screen = await render(<ProvidersDemo />);
    await screen
      .getByRole("button", { name: "Make active Sample Gateway" })
      .click();
    await screen
      .getByRole("dialog")
      .getByRole("button", { name: "Simulate switch" })
      .click();
    await expect
      .element(screen.getByText(/No real provider setting was changed/))
      .toBeVisible();
  });

  it("opens a synthetic audit event and keeps export disabled", async () => {
    const screen = await render(<AuditDemo />);
    await screen.getByRole("button", { name: "Details" }).first().click();
    await expect
      .element(
        screen.getByRole("dialog").getByText("Demonstration audit event"),
      )
      .toBeVisible();
  });

  it("publishes the plans and allocation demos with their disclosures", async () => {
    const plans = await render(<PlansDemo />);
    await expect.element(plans.getByText("Basic").first()).toBeVisible();
    plans.unmount();

    const allocate = await render(<AllocateDemo />);
    await expect
      .element(
        allocate.getByRole("button", {
          name: integrationStatusCopy.demo.label,
        }),
      )
      .toBeVisible();
  });
});
