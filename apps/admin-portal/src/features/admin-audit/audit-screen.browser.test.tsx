import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import {
  DEFAULT_AUDIT_FILTERS,
  type AuditAction,
  type AuditFilters,
} from "./audit-model";
import { auditPreview } from "./audit-preview.fixtures";
import { AuditScreen } from "./audit-screen";

const GUID = "0f0e0d0c-0000-4000-8000-000000000002";

function Harness({
  onAction = vi.fn(),
  onFiltersChange,
}: Readonly<{
  onAction?: (action: AuditAction) => void;
  onFiltersChange: (filters: AuditFilters) => void;
}>) {
  const [filters, setFilters] = useState(DEFAULT_AUDIT_FILTERS);
  function change(next: AuditFilters) {
    onFiltersChange(next);
    setFilters(next);
  }
  return (
    <AuditScreen
      exportAction={{
        reason: "Export is not available yet.",
        state: "unavailable",
      }}
      filters={filters}
      model={auditPreview}
      onAction={onAction}
      onFiltersChange={change}
      range={{ end: "2026-11-30", start: "2026-11-01" }}
    />
  );
}

describe("AuditScreen", () => {
  it("reports action and target type filters with backend identifiers", async () => {
    const onFiltersChange = vi.fn();
    const screen = await render(<Harness onFiltersChange={onFiltersChange} />);

    await screen.getByLabelText("Action").selectOptions("users.roles.assigned");
    await screen
      .getByLabelText("Target type")
      .selectOptions("SubscriptionPlan");
    expect(onFiltersChange).toHaveBeenLastCalledWith({
      ...DEFAULT_AUDIT_FILTERS,
      action: "users.roles.assigned",
      targetType: "SubscriptionPlan",
    });

    await screen.getByRole("button", { name: "Clear filters" }).click();
    expect(onFiltersChange).toHaveBeenLastCalledWith(DEFAULT_AUDIT_FILTERS);
  });

  it("starts a custom range from the period on screen", async () => {
    const onFiltersChange = vi.fn();
    const screen = await render(<Harness onFiltersChange={onFiltersChange} />);

    await screen.getByLabelText("Occurred").selectOptions("custom");
    expect(onFiltersChange).toHaveBeenLastCalledWith({
      ...DEFAULT_AUDIT_FILTERS,
      from: "2026-11-01",
      range: "custom",
      to: "2026-11-30",
    });
    await expect
      .element(screen.getByLabelText("End date (UTC), included"))
      .toHaveValue("2026-11-30");
  });

  it("applies identifier filters together on submit, trimmed", async () => {
    const onFiltersChange = vi.fn();
    const screen = await render(<Harness onFiltersChange={onFiltersChange} />);

    const toggle = screen.getByRole("button", { name: "More filters" });
    await expect.element(toggle).toHaveAttribute("aria-expanded", "false");
    await toggle.click();
    await screen.getByLabelText("Administrator ID").fill(`  ${GUID} `);
    await screen.getByLabelText("Correlation ID").fill("corr-1");
    expect(onFiltersChange).not.toHaveBeenCalled();

    await screen.getByRole("button", { name: "Apply" }).click();
    expect(onFiltersChange).toHaveBeenLastCalledWith({
      ...DEFAULT_AUDIT_FILTERS,
      actorUserId: GUID,
      correlationId: "corr-1",
    });
    await expect
      .element(screen.getByRole("button", { name: "Fewer filters (2)" }))
      .toBeVisible();
  });

  it("keeps export disabled and reports details for a record", async () => {
    const onAction = vi.fn();
    const screen = await render(
      <Harness onAction={onAction} onFiltersChange={vi.fn()} />,
    );

    await expect
      .element(screen.getByRole("button", { name: "Export CSV" }))
      .toBeDisabled();
    await expect
      .element(screen.getByText("Export is not available yet."))
      .toBeVisible();

    await screen.getByRole("button", { name: "Details" }).first().click();
    expect(onAction).toHaveBeenCalledTimes(1);
    expect(onAction).toHaveBeenLastCalledWith({
      eventId: "0f0e0d0c-0000-4000-8000-000000000001",
      type: "viewDetails",
    });
  });
});
