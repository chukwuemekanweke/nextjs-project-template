import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { render } from "vitest-browser-react";
import type { AdminOptionsState } from "../admin-billing-shared/billing-model";
import { PaymentsScreen } from "./payments-list";
import {
  DEFAULT_PAYMENT_FILTERS,
  type AdminPaymentFilters,
} from "./payments-model";
import { fixturePaymentList } from "./payments-preview.fixtures";

const options: AdminOptionsState = {
  options: [{ label: "Fixture", value: "fixture-id" }],
  state: "ready",
};

function Harness({ onLoadMore }: { onLoadMore: () => void }) {
  const [filters, setFilters] = useState<AdminPaymentFilters>(
    DEFAULT_PAYMENT_FILTERS,
  );
  return (
    <PaymentsScreen
      currencyOptions={options}
      filters={filters}
      hasNextPage
      onFiltersChange={setFilters}
      onLoadMore={onLoadMore}
      providerOptions={options}
      state={fixturePaymentList()}
    />
  );
}

describe("PaymentsScreen interactions", () => {
  it("reports authoritative ID/enum filters and cursor load-more intent", async () => {
    const onLoadMore = vi.fn();
    const screen = await render(<Harness onLoadMore={onLoadMore} />);
    await screen.getByLabelText("Provider").selectOptions("fixture-id");
    await screen.getByLabelText("Currency").selectOptions("fixture-id");
    await screen.getByLabelText("Intent").selectOptions("Subscription");
    await screen.getByLabelText("Status").selectOptions("Underpaid");
    await expect
      .element(screen.getByLabelText("Status"))
      .toHaveValue("Underpaid");
    await screen.getByRole("button", { name: "Load more payments" }).click();
    expect(onLoadMore).toHaveBeenCalledOnce();
  });

  it("exposes inclusive UTC fields for a custom range", async () => {
    const screen = await render(<Harness onLoadMore={vi.fn()} />);
    await screen.getByLabelText("Created").selectOptions("custom");
    await expect
      .element(screen.getByLabelText("Start date (UTC)"))
      .toBeVisible();
    await expect.element(screen.getByLabelText("End date (UTC)")).toBeVisible();
  });
});
