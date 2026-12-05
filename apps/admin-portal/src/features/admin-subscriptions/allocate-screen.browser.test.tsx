import { ApiError } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { AllocateScreen } from "./allocate-screen";
import type { AllocationIntent } from "./allocation-model";
import {
  FIXTURE_PLAN_STANDARD_ID,
  FIXTURE_STAKEHOLDER_ID,
  FIXTURE_TENANT_ID,
  FIXTURE_TENANT_TWO_ID,
  fixtureAllocationPlans,
  fixtureAllocationTenants,
  fixtureAllocationUsers,
  readyLookup,
} from "./subscriptions-preview.fixtures";

/*
 * Allocation form lifecycle (CAF-FE-016): owner and dependent fields,
 * review, the step-up confirmation, one request per confirmation, and
 * failures returned to the right place with the draft kept. Preview
 * fixtures only; `onAllocate` stands in for the API.
 */

type Allocate = (intent: AllocationIntent, code: string) => Promise<void>;

function screen(
  options: Readonly<{
    onAllocate?: Allocate;
    onUserSearch?: (tenantId: string | null, query: string) => void;
  }> = {},
) {
  return render(
    <AllocateScreen
      onAllocate={options.onAllocate ?? (() => Promise.resolve())}
      onUserSearch={options.onUserSearch}
      plans={readyLookup(fixtureAllocationPlans)}
      tenants={readyLookup(fixtureAllocationTenants)}
      today="2026-12-05"
      users={readyLookup(fixtureAllocationUsers)}
    />,
  );
}

/** A picker row, clicked by its visible label like a user would. */
const pick = (group: string, name: string) =>
  page.getByRole("group", { name: group }).getByText(name, { exact: true });
const tenantRadio = (name: string) => pick("Matching tenants", name);
const userRow = () => pick("Matching users", "Fixture User 1");
const reviewDialog = () =>
  page.getByRole("dialog", { name: "Review allocation" });
const stepUpDialog = () =>
  page.getByRole("dialog", { name: "Confirm it's you" });
const reason = () => page.getByRole("textbox", { name: /^Reason/ });

async function fillTenantAllocation() {
  await tenantRadio("Fixture Tenant").click();
  await page
    .getByRole("combobox", { name: /^Plan/ })
    .selectOptions("Fixture Standard");
  await reason().fill("  Partner launch  ");
}

async function review() {
  await page.getByRole("button", { name: "Review allocation" }).click();
  await reviewDialog().getByRole("button", { name: "Continue" }).click();
}

async function enterCode(code: string) {
  await userEvent.click(stepUpDialog().getByLabelText("Character 1 of 6"));
  await userEvent.keyboard(code);
  await stepUpDialog()
    .getByRole("button", { name: "Allocate subscription" })
    .click();
}

describe("allocation form", () => {
  it("validates before review and asks for no code", async () => {
    const onAllocate = vi.fn<Allocate>();
    screen({ onAllocate });
    await page.getByRole("button", { name: "Review allocation" }).click();
    await expect.element(page.getByText("Choose a tenant.")).toBeVisible();
    await expect.element(page.getByText("Choose a plan.")).toBeVisible();
    await expect
      .element(page.getByText(/Enter a reason\. It is recorded/))
      .toBeVisible();
    await expect.element(reviewDialog()).not.toBeInTheDocument();
    expect(onAllocate).not.toHaveBeenCalled();
  });

  it("reviews, verifies and sends one exact tenant-owned request", async () => {
    const onAllocate = vi.fn<Allocate>(() => Promise.resolve());
    screen({ onAllocate });
    await fillTenantAllocation();
    await page.getByRole("button", { name: "Review allocation" }).click();
    await expect
      .element(reviewDialog().getByText("None · complimentary, no charge"))
      .toBeVisible();
    await expect
      .element(reviewDialog().getByText("Off · allocations never renew"))
      .toBeVisible();
    await reviewDialog().getByRole("button", { name: "Continue" }).click();
    await expect
      .element(
        stepUpDialog().getByText("Allocate Fixture Standard to Fixture Tenant"),
      )
      .toBeVisible();
    await enterCode("123456");

    await vi.waitFor(() => expect(onAllocate).toHaveBeenCalledTimes(1));
    const [intent, code] = onAllocate.mock.calls[0]!;
    expect(code).toBe("123456");
    expect(intent.request).toEqual({
      allocationSource: "AdminAllocation",
      autoRenew: false,
      billingAccountOwnerType: "Tenant",
      billingInterval: "Monthly",
      planId: FIXTURE_PLAN_STANDARD_ID,
      reason: "Partner launch",
      tenantId: FIXTURE_TENANT_ID,
    });
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
  });

  it("allocates to a user through their stakeholder in the chosen tenant", async () => {
    const onUserSearch = vi.fn();
    const onAllocate = vi.fn<Allocate>(() => Promise.resolve());
    screen({ onAllocate, onUserSearch });
    await page.getByRole("radio", { exact: true, name: "User" }).click();
    await expect
      .element(page.getByRole("searchbox", { name: /User in this tenant/ }))
      .toBeDisabled();
    await fillTenantAllocation();
    expect(onUserSearch).toHaveBeenLastCalledWith(FIXTURE_TENANT_ID, "");
    await userRow().click();
    await review();
    await enterCode("123456");

    await vi.waitFor(() => expect(onAllocate).toHaveBeenCalledTimes(1));
    expect(onAllocate.mock.calls[0]![0].request).toMatchObject({
      billingAccountOwnerType: "Stakeholder",
      stakeholderId: FIXTURE_STAKEHOLDER_ID,
      tenantId: FIXTURE_TENANT_ID,
    });
  });

  it("clears the user when the tenant or owner type changes", async () => {
    const onUserSearch = vi.fn();
    screen({ onUserSearch });
    await page.getByRole("radio", { exact: true, name: "User" }).click();
    await tenantRadio("Fixture Tenant").click();
    await userRow().click();
    await expect
      .element(page.getByText("Selected: Fixture User 1"))
      .toBeVisible();

    await tenantRadio("Fixture Tenant Two").click();
    expect(onUserSearch).toHaveBeenLastCalledWith(FIXTURE_TENANT_TWO_ID, "");
    await expect
      .element(page.getByText("Selected: Fixture User 1"))
      .not.toBeInTheDocument();

    await tenantRadio("Fixture Tenant").click();
    await userRow().click();
    await page.getByRole("radio", { exact: true, name: "Tenant" }).click();
    expect(onUserSearch).toHaveBeenLastCalledWith(null, "");
    await page.getByRole("radio", { exact: true, name: "User" }).click();
    await expect
      .element(page.getByText("Selected: Fixture User 1"))
      .not.toBeInTheDocument();
  });

  it("clears an interval the new plan does not offer", async () => {
    screen();
    const plan = page.getByRole("combobox", { name: /^Plan/ });
    const interval = page.getByRole("combobox", { name: /Billing interval/ });
    await plan.selectOptions("Fixture Premium");
    await expect.element(interval).toHaveValue("");
    await interval.selectOptions("Yearly");
    await plan.selectOptions("Fixture Standard");
    await expect.element(interval).toHaveValue("Monthly");
  });

  it("sends nothing when verification is cancelled and keeps the draft", async () => {
    const onAllocate = vi.fn<Allocate>();
    screen({ onAllocate });
    await fillTenantAllocation();
    await review();
    await stepUpDialog().getByRole("button", { name: "Cancel" }).click();
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
    expect(onAllocate).not.toHaveBeenCalled();
    await expect.element(reason()).toHaveValue("  Partner launch  ");
  });

  it("keeps verifying after a rejected code and resends the same request", async () => {
    const onAllocate = vi
      .fn<Allocate>()
      .mockRejectedValueOnce(
        new ApiError({
          code: "mfa_verification_failed",
          kind: "unauthorized",
          safeMessage: "Rejected",
          status: 401,
        }),
      )
      .mockResolvedValueOnce();
    screen({ onAllocate });
    await fillTenantAllocation();
    await review();
    await enterCode("111111");
    await expect
      .element(stepUpDialog().getByText(/authenticator code wasn't accepted/))
      .toBeVisible();
    await enterCode("222222");
    await vi.waitFor(() => expect(onAllocate).toHaveBeenCalledTimes(2));
    expect(onAllocate.mock.calls.map((call) => call[1])).toEqual([
      "111111",
      "222222",
    ]);
    expect(onAllocate.mock.calls[1]![0].request).toEqual(
      onAllocate.mock.calls[0]![0].request,
    );
  });

  it("returns a backend field error to the form and keeps the draft", async () => {
    const onAllocate = vi.fn<Allocate>().mockRejectedValueOnce(
      new ApiError({
        kind: "validation",
        safeMessage: "Invalid",
        status: 400,
        validationErrors: {
          EndAtUtc: ["EndAtUtc must be later than the entitlement start."],
        },
      }),
    );
    screen({ onAllocate });
    await fillTenantAllocation();
    await review();
    await enterCode("123456");
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
    await expect
      .element(
        page.getByText("EndAtUtc must be later than the entitlement start."),
      )
      .toBeVisible();
    await expect
      .element(page.getByText(/Check the highlighted fields/))
      .toBeVisible();
    await expect.element(reason()).toHaveValue("  Partner launch  ");
  });

  it("explains an overlapping entitlement without claiming success", async () => {
    const onAllocate = vi.fn<Allocate>().mockRejectedValueOnce(
      new ApiError({
        kind: "conflict",
        safeMessage: "Conflict",
        status: 409,
      }),
    );
    screen({ onAllocate });
    await fillTenantAllocation();
    await review();
    await enterCode("123456");
    await expect.element(page.getByText(/overlapping period/)).toBeVisible();
    await expect
      .element(page.getByText(/allocated successfully|payment received/i))
      .not.toBeInTheDocument();
  });

  it("sends one request while pending and locks the form", async () => {
    let finish: () => void = () => undefined;
    const onAllocate = vi.fn<Allocate>(
      () =>
        new Promise<void>((resolve) => {
          finish = resolve;
        }),
    );
    screen({ onAllocate });
    await fillTenantAllocation();
    await review();
    await userEvent.click(stepUpDialog().getByLabelText("Character 1 of 6"));
    await userEvent.keyboard("123456");
    const confirm = stepUpDialog().getByRole("button", {
      name: "Allocate subscription",
    });
    await confirm.click();
    await userEvent.keyboard("{Enter}");
    // The form sits behind the modal (aria-hidden), so read it directly.
    await vi.waitFor(() =>
      expect(document.querySelector("textarea")?.disabled).toBe(true),
    );
    expect(onAllocate).toHaveBeenCalledTimes(1);
    finish();
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
  });
});
