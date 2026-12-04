import { ApiError } from "@template/api-client";
import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import {
  SubscriptionDetailScreen,
  type SubscriptionActionHandler,
} from "./subscription-detail";
import { fixtureSubscriptionDetail } from "./subscriptions-preview.fixtures";

/*
 * Subscription action lifecycle: the step-up confirmation (code plus audit
 * reason), one request per confirmation, failures kept in the dialog and
 * never reported as success. Preview fixtures only; no API.
 */

const stepUpDialog = () =>
  page.getByRole("dialog", { name: "Confirm it's you" });

async function enterCode(code: string) {
  const first = document.getElementById(
    document.querySelector<HTMLLabelElement>("label[for$='-code-0']")
      ?.htmlFor ?? "",
  );
  if (!first) throw new Error("Authenticator code input not found");
  await userEvent.click(first);
  await userEvent.keyboard(code);
}

describe("subscription actions", () => {
  it("needs a reason and a code, then sends the action once", async () => {
    const onAction = vi.fn<SubscriptionActionHandler>(() => Promise.resolve());
    render(
      <SubscriptionDetailScreen
        onAction={onAction}
        state={{ record: fixtureSubscriptionDetail(), state: "ready" }}
      />,
    );
    await page.getByRole("button", { name: "Cancel at period end" }).click();
    await expect
      .element(stepUpDialog().getByText(/until the current period ends/))
      .toBeVisible();
    await stepUpDialog()
      .getByRole("button", { name: "Cancel at period end" })
      .click();
    expect(onAction).not.toHaveBeenCalled();

    await stepUpDialog()
      .getByRole("textbox", { name: /Reason/ })
      .fill("Customer request");
    await enterCode("123456");
    await stepUpDialog()
      .getByRole("button", { name: "Cancel at period end" })
      .click();
    await vi.waitFor(() => expect(onAction).toHaveBeenCalledTimes(1));
    expect(onAction).toHaveBeenCalledWith("cancelAtPeriodEnd", {
      code: "123456",
      reason: "Customer request",
    });
    await expect.element(stepUpDialog()).not.toBeInTheDocument();
  });

  it("keeps a rejected action in the dialog with safe copy", async () => {
    const onAction = vi.fn<SubscriptionActionHandler>(() =>
      Promise.reject(
        new ApiError({
          kind: "conflict",
          safeMessage: "raw backend detail",
          status: 409,
        }),
      ),
    );
    render(
      <SubscriptionDetailScreen
        onAction={onAction}
        state={{ record: fixtureSubscriptionDetail(), state: "ready" }}
      />,
    );
    await page.getByRole("button", { name: "Cancel now" }).click();
    await stepUpDialog()
      .getByRole("textbox", { name: /Reason/ })
      .fill("Fraud");
    await enterCode("654321");
    await stepUpDialog()
      .getByRole("button", { name: "Cancel immediately" })
      .click();
    await expect
      .element(stepUpDialog().getByText(/no longer allows the action/))
      .toBeVisible();
    expect(document.body.textContent).not.toContain("raw backend detail");
    expect(onAction).toHaveBeenCalledTimes(1);
  });

  it("allows a fulfillment retry without a reason", async () => {
    const onAction = vi.fn<SubscriptionActionHandler>(() => Promise.resolve());
    render(
      <SubscriptionDetailScreen
        onAction={onAction}
        state={{
          record: fixtureSubscriptionDetail({ fulfillmentStatus: "Blocked" }),
          state: "ready",
        }}
      />,
    );
    await page.getByRole("button", { name: "Retry fulfillment" }).click();
    await enterCode("111222");
    await stepUpDialog().getByRole("button", { name: "Request retry" }).click();
    await vi.waitFor(() =>
      expect(onAction).toHaveBeenCalledWith("retryFulfillment", {
        code: "111222",
      }),
    );
  });
});
