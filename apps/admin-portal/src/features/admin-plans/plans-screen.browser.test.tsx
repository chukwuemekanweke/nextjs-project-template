import { ApiError } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { AdminPlan } from "./plans-model";
import {
  PlansScreen,
  type SavePlanHandler,
  type SetPlanActivationHandler,
} from "./plans-screen";
import { fixturePlan, fixturePlanList } from "./plans-preview.fixtures";

/*
 * Plan save and activation lifecycle: form validation, the step-up
 * confirmation, a single request per confirmation, and failures returned to
 * the right place. Preview fixtures only; the handlers stand in for the API.
 */

const NGN = "11111111-1111-4111-8111-111111111111";
const currencies = {
  options: [{ label: "NGN", value: NGN }],
  state: "ready",
} as const;

function screen(
  options: Readonly<{
    onSavePlan?: SavePlanHandler;
    onSetActivation?: SetPlanActivationHandler;
    rows?: readonly AdminPlan[];
  }> = {},
) {
  return render(
    <PlansScreen
      currencyOptions={currencies}
      onSavePlan={options.onSavePlan ?? (() => Promise.resolve())}
      onSetActivation={options.onSetActivation ?? (() => Promise.resolve())}
      state={fixturePlanList(options.rows ?? [fixturePlan(1)])}
    />,
  );
}

const stepUpDialog = () =>
  page.getByRole("dialog", { name: "Confirm it's you" });

async function confirmStepUp(reason: string, code: string) {
  await stepUpDialog()
    .getByRole("textbox", { name: /Reason/ })
    .fill(reason);
  const first = document.getElementById(
    document.querySelector<HTMLLabelElement>("label[for$='-code-0']")
      ?.htmlFor ?? "",
  );
  if (!first) throw new Error("Authenticator code input not found");
  await userEvent.click(first);
  await userEvent.keyboard(code);
  await stepUpDialog().getByRole("button", { name: "Save plan" }).click();
}

describe("plan editor lifecycle", () => {
  it("validates before asking for a code, then sends one exact create request", async () => {
    const onSavePlan = vi.fn<SavePlanHandler>(() => Promise.resolve());
    screen({ onSavePlan });
    await page.getByRole("button", { name: "New plan" }).click();
    const editor = page.getByRole("dialog", { name: "New plan" });
    await editor.getByRole("button", { name: "Save plan" }).click();
    await expect.element(editor.getByText("Enter a plan name.")).toBeVisible();
    await expect.element(stepUpDialog()).not.toBeInTheDocument();

    await editor.getByRole("textbox", { name: /^Name/ }).fill("Team");
    await editor.getByRole("textbox", { name: /^Code/ }).fill("TEAM_1");
    await editor
      .getByRole("textbox", { name: /Monthly price/ })
      .fill("12,500.50");
    await editor.getByRole("button", { name: "Add feature" }).click();
    await editor.getByRole("textbox", { name: "Feature 1" }).fill("5 seats");
    await editor.getByRole("button", { name: "Save plan" }).click();

    await confirmStepUp("Launch team plan", "123456");
    await vi.waitFor(() => expect(onSavePlan).toHaveBeenCalledTimes(1));
    expect(onSavePlan).toHaveBeenCalledWith(
      {
        request: {
          code: "TEAM_1",
          currencyId: NGN,
          features: ["5 seats"],
          isActive: true,
          name: "Team",
          // The typed amount, unscaled: 12,500.50 is sent as 12500.5.
          prices: [{ billingInterval: "Monthly", price: 12_500.5 }],
        },
        type: "create",
      },
      { code: "123456", reason: "Launch team plan" },
    );
    await expect.element(editor).not.toBeInTheDocument();
  });

  it("keeps the confirmation open for a new code after a rejected one", async () => {
    const onSavePlan = vi
      .fn<SavePlanHandler>()
      .mockRejectedValueOnce(
        new ApiError({
          code: "mfa_verification_failed",
          kind: "unauthorized",
          safeMessage: "Rejected",
          status: 401,
        }),
      )
      .mockResolvedValueOnce();
    screen({ onSavePlan });
    await page.getByRole("button", { name: "Edit Fixture Plan 1" }).click();
    const editor = page.getByRole("dialog", { name: "Edit Fixture Plan 1" });
    await expect
      .element(editor.getByRole("textbox", { name: /Monthly price/ }))
      .toHaveValue("5000.00");
    await editor.getByRole("button", { name: "Save plan" }).click();
    await confirmStepUp("Copy update", "111111");
    await expect
      .element(stepUpDialog().getByText(/authenticator code wasn't accepted/))
      .toBeVisible();
    expect(onSavePlan).toHaveBeenCalledTimes(1);

    // A retry is a new confirmation with a new code, never a replay.
    await confirmStepUp("Copy update", "222222");
    await vi.waitFor(() => expect(onSavePlan).toHaveBeenCalledTimes(2));
    expect(onSavePlan.mock.calls[1]?.[1]).toEqual({
      code: "222222",
      reason: "Copy update",
    });
  });

  it("returns a duplicate code to the Code field", async () => {
    const onSavePlan = vi.fn<SavePlanHandler>(() =>
      Promise.reject(
        new ApiError({ kind: "conflict", safeMessage: "Exists", status: 409 }),
      ),
    );
    screen({ onSavePlan });
    await page.getByRole("button", { name: "New plan" }).click();
    const editor = page.getByRole("dialog", { name: "New plan" });
    await editor.getByRole("textbox", { name: /^Name/ }).fill("Pro");
    await editor.getByRole("textbox", { name: /^Code/ }).fill("FIXTURE_1");
    await editor.getByRole("textbox", { name: /Monthly price/ }).fill("0");
    await editor.getByRole("button", { name: "Save plan" }).click();
    await confirmStepUp("Launch", "123456");
    await expect
      .element(editor.getByText("A plan with this code already exists."))
      .toBeVisible();
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
  });
});

describe("plan activation", () => {
  it("states the consequence and sends the requested state once", async () => {
    let finish: () => void = () => undefined;
    const onSetActivation = vi.fn<SetPlanActivationHandler>(
      () => new Promise<void>((resolve) => (finish = resolve)),
    );
    screen({ onSetActivation });
    await page
      .getByRole("button", { name: "Deactivate Fixture Plan 1" })
      .click();
    await expect
      .element(stepUpDialog().getByText(/Existing subscriptions/))
      .toBeVisible();
    await stepUpDialog()
      .getByRole("textbox", { name: /Reason/ })
      .fill("Retired");
    const first = document.getElementById(
      document.querySelector<HTMLLabelElement>("label[for$='-code-0']")
        ?.htmlFor ?? "",
    );
    if (!first) throw new Error("Authenticator code input not found");
    await userEvent.click(first);
    await userEvent.keyboard("654321");
    const confirm = stepUpDialog().getByRole("button", {
      name: "Deactivate plan",
    });
    await confirm.click();
    await vi.waitFor(() => expect(onSetActivation).toHaveBeenCalledTimes(1));
    expect(onSetActivation.mock.calls[0]?.[0]).toMatchObject({
      isActive: false,
      plan: { id: "plan-fixture-1" },
    });
    // Pending: the confirmation can't be sent twice.
    await expect.element(confirm).toHaveAttribute("aria-busy", "true");
    finish();
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
  });
});
