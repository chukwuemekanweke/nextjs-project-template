import { describe, expect, it, vi } from "vitest";
import { page, userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import { STEP_UP_ENROLLMENT_MESSAGE } from "./admin-action-failure";
import { AdminStepUpDialog } from "./step-up-dialog";

function renderDialog(
  props: Partial<Parameters<typeof AdminStepUpDialog>[0]> = {},
) {
  const onSubmit = vi.fn();
  const result = render(
    <AdminStepUpDialog
      action={{ title: "Lock Ada Lovelace" }}
      confirmLabel="Lock account"
      description="Locking an account needs a fresh authenticator check."
      onCancel={vi.fn()}
      onSubmit={onSubmit}
      open
      reason={{ label: "Reason", required: true }}
      {...props}
    />,
  );
  return { onSubmit, result };
}

async function typeCode(code: string) {
  await userEvent.click(page.getByLabelText("Character 1 of 6"));
  await userEvent.keyboard(code);
}

describe("AdminStepUpDialog (CAF-FE-019)", () => {
  it("links an administrator without an authenticator to Account security", async () => {
    await renderDialog({ error: STEP_UP_ENROLLMENT_MESSAGE });

    const link = page.getByRole("link", { name: "Set up authenticator" });
    await expect.element(link).toBeVisible();
    await expect.element(link).toHaveAttribute("href", "/security");
  });

  it("offers no enrollment link for other failures", async () => {
    await renderDialog({
      error:
        "That authenticator code wasn't accepted. Enter a new code from your authenticator app.",
    });

    await expect
      .element(page.getByRole("link", { name: "Set up authenticator" }))
      .not.toBeInTheDocument();
  });

  it("submits a string code with its leading zero and the trimmed reason", async () => {
    const { onSubmit } = await renderDialog();

    await page.getByLabelText(/^Reason/).fill("  Fraud review  ");
    await typeCode("012345");
    await page.getByRole("button", { name: "Lock account" }).click();

    expect(onSubmit).toHaveBeenCalledExactlyOnceWith({
      code: "012345",
      reason: "Fraud review",
    });
  });

  it("blocks an incomplete code and a missing reason", async () => {
    const { onSubmit } = await renderDialog();

    await typeCode("12345");
    await page.getByRole("button", { name: "Lock account" }).click();

    await expect
      .element(page.getByText("Enter a reason for this action."))
      .toBeVisible();
    await expect
      .element(page.getByText(/Enter the 6-digit code/))
      .toBeVisible();
    expect(onSubmit).not.toHaveBeenCalled();
  });

  it("does not submit again while a request is pending", async () => {
    const { onSubmit } = await renderDialog({ pending: true });

    await page.getByRole("button", { name: "Lock account" }).click({
      force: true,
    });
    expect(onSubmit).not.toHaveBeenCalled();
  });
});
