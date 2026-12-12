import { useState } from "react";
import { describe, expect, it, vi } from "vitest";
import { userEvent } from "vitest/browser";
import { render } from "vitest-browser-react";
import type { AdminListState } from "./admin-read-state";
import { AdminListPager, AdminListTable } from "./admin-states";
import { AdminChartSection } from "./chart-section";
import { AdminDonutChart } from "./donut-chart";
import { AdminRangeFilter } from "./filter-bar";
import { AdminKpiCard } from "./kpi-card";
import type { AdminReportingRange } from "./utc-range";
import { AdminListCard } from "./list-detail";

type Row = Readonly<{ id: string }>;

function ListHarness({
  onPageChange,
  state,
}: Readonly<{
  onPageChange: (page: number) => void;
  state: Exclude<AdminListState<Row>, { state: "forbidden" }>;
}>) {
  return (
    <AdminListCard
      footer={
        <AdminListPager
          label="Records pages"
          onPageChange={onPageChange}
          state={state}
        />
      }
      title="Records"
    >
      <AdminListTable
        caption="Records"
        columns={[{ cell: (row: Row) => row.id, header: "Id" }]}
        emptyTitle="No records"
        keyField={(row) => row.id}
        loadingLabel="Loading records"
        onPageChange={onPageChange}
        state={state}
      />
    </AdminListCard>
  );
}

describe("admin list pagination", () => {
  it("offers a way back when a requested page is past the results", async () => {
    const onPageChange = vi.fn();
    const screen = await render(
      <ListHarness
        onPageChange={onPageChange}
        state={{
          page: 4,
          pageSize: 20,
          rows: [],
          state: "ready",
          totalItems: 40,
          totalPages: 2,
        }}
      />,
    );

    await expect
      .element(screen.getByText("No results on this page"))
      .toBeVisible();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    expect(onPageChange).toHaveBeenLastCalledWith(1);

    await screen.getByRole("button", { name: "Previous" }).click();
    expect(onPageChange).toHaveBeenLastCalledWith(3);
  });

  it("pages forward from the footer pager", async () => {
    const onPageChange = vi.fn();
    const screen = await render(
      <ListHarness
        onPageChange={onPageChange}
        state={{
          page: 1,
          pageSize: 1,
          rows: [{ id: "record-1" }],
          state: "ready",
          totalItems: 2,
          totalPages: 2,
        }}
      />,
    );

    await expect
      .element(screen.getByRole("navigation", { name: "Records pages" }))
      .toHaveTextContent("Showing 1–1 of 2");
    await screen.getByRole("button", { name: "Next" }).click();
    expect(onPageChange).toHaveBeenCalledWith(2);
  });
});

describe("admin cursor list", () => {
  function CursorHarness({
    onFirstPage,
    onNext = () => undefined,
    onPrevious = () => undefined,
    state,
  }: Readonly<{
    onFirstPage?: () => void;
    onNext?: () => void;
    onPrevious?: () => void;
    state: Exclude<AdminListState<Row>, { state: "forbidden" }>;
  }>) {
    return (
      <AdminListCard
        footer={
          <AdminListPager
            label="Records pages"
            onNext={onNext}
            onPrevious={onPrevious}
            state={state}
          />
        }
        title="Records"
      >
        <AdminListTable
          caption="Records"
          columns={[{ cell: (row: Row) => row.id, header: "Id" }]}
          emptyTitle="No records"
          keyField={(row) => row.id}
          loadingLabel="Loading records"
          onFirstPage={onFirstPage}
          onRetry={() => undefined}
          state={state}
        />
      </AdminListCard>
    );
  }

  it("recovers a rejected cursor by returning to the first page", async () => {
    const onFirstPage = vi.fn();
    const screen = await render(
      <CursorHarness
        onFirstPage={onFirstPage}
        state={{ message: "Invalid cursor.", state: "error" }}
      />,
    );
    await screen.getByRole("button", { name: "Back to first page" }).click();
    expect(onFirstPage).toHaveBeenCalledOnce();
  });

  it("offers no first-page action for a first-page error", async () => {
    const screen = await render(
      <CursorHarness state={{ message: "Down.", state: "error" }} />,
    );
    await expect
      .element(screen.getByRole("button", { name: "Try again" }))
      .toBeVisible();
    expect(
      screen.getByRole("button", { name: "Back to first page" }).query(),
    ).toBeNull();
  });

  it("shows result-only text and boundary controls for a cursor page", async () => {
    const onNext = vi.fn();
    const onFirstPage = vi.fn();
    const screen = await render(
      <CursorHarness
        onFirstPage={onFirstPage}
        onNext={onNext}
        state={{
          hasNextPage: false,
          hasPreviousPage: true,
          pagination: "cursor",
          rows: [],
          state: "ready",
        }}
      />,
    );
    await expect
      .element(screen.getByRole("navigation", { name: "Records pages" }))
      .toHaveTextContent("No results");
    await expect
      .element(screen.getByRole("button", { name: "Next" }))
      .toBeDisabled();
    await screen.getByRole("button", { name: "Back to first page" }).click();
    expect(onFirstPage).toHaveBeenCalledOnce();
    expect(onNext).not.toHaveBeenCalled();
  });
});

describe("admin chart period selection", () => {
  function ChartHarness({
    onSelect,
  }: Readonly<{ onSelect: (category: string | null) => void }>) {
    const [selected, setSelected] = useState<string | null>(null);
    function select(category: string | null) {
      onSelect(category);
      setSelected(category);
    }
    return (
      <AdminChartSection
        data={{
          categories: ["Mon", "Tue", "Wed"],
          series: [{ label: "Users", series: 1, values: [3, 5, 4] }],
          state: "ready",
          summary: "Users by day.",
        }}
        kind="bars"
        selection={{ label: "Period", onSelect: select, selected }}
        title="Users"
      />
    );
  }

  it("selects with the keyboard and clears on a second press", async () => {
    const onSelect = vi.fn();
    const screen = await render(<ChartHarness onSelect={onSelect} />);
    const tue = screen.getByRole("button", { name: "Tue" });

    const mon = screen.getByRole("button", { name: "Mon" });

    // One tab stop for the whole plot; arrows, Home and End move between
    // periods (roving tabindex).
    await userEvent.click(mon);
    expect(onSelect).toHaveBeenLastCalledWith("Mon");
    await userEvent.keyboard("{ArrowRight}");
    await expect.element(tue).toHaveFocus();
    await expect.element(tue).toHaveAttribute("tabindex", "0");
    await expect.element(mon).toHaveAttribute("tabindex", "-1");
    await userEvent.keyboard("{Home}");
    await expect.element(mon).toHaveFocus();
    await userEvent.keyboard("{End}");
    await expect
      .element(screen.getByRole("button", { name: "Wed" }))
      .toHaveFocus();
    await userEvent.keyboard("{ArrowLeft}");
    await expect.element(tue).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onSelect).toHaveBeenLastCalledWith("Tue");
    await expect.element(tue).toHaveAttribute("aria-pressed", "true");
    await expect
      .element(screen.getByText("Selected: Tue.", { exact: false }))
      .toBeVisible();

    await userEvent.keyboard(" ");
    expect(onSelect).toHaveBeenLastCalledWith(null);
    await expect.element(tue).toHaveAttribute("aria-pressed", "false");
  });
});

describe("admin chart series and legend selection", () => {
  it("selects one series in one period, or one series across the chart", async () => {
    const onSelectSeries = vi.fn();
    const onSelectLegend = vi.fn();
    const screen = await render(
      <AdminChartSection
        data={{
          categories: ["Mon", "Tue"],
          series: [
            { label: "New", series: 1, values: [3, 5] },
            { label: "Churned", series: 2, values: [1, null] },
          ],
          state: "ready",
          summary: "New and churned by day.",
        }}
        kind="bars"
        selection={{
          hint: "Select a bar",
          label: "Lifecycle",
          onSelectLegend,
          onSelectSeries,
          selected: null,
        }}
        title="New vs churned"
      />,
    );
    const churnedMon = screen.getByRole("button", { name: "Mon, Churned: 1" });
    await churnedMon.click();
    expect(onSelectSeries).toHaveBeenLastCalledWith("Mon", "Churned", 0);
    // Series targets are actions, not toggles.
    await expect.element(churnedMon).not.toHaveAttribute("aria-pressed");
    // One tab stop; arrows move through every bar in reading order.
    await userEvent.keyboard("{ArrowRight}");
    const newTue = screen.getByRole("button", { name: "Tue, New: 5" });
    await expect.element(newTue).toHaveFocus();
    await userEvent.keyboard("{Enter}");
    expect(onSelectSeries).toHaveBeenLastCalledWith("Tue", "New", 1);
    await expect
      .element(
        screen.getByRole("button", { name: "Tue, Churned: not reported" }),
      )
      .toBeInTheDocument();

    await screen
      .getByRole("button", {
        name: "Churned — list every record in the period",
      })
      .click();
    expect(onSelectLegend).toHaveBeenCalledWith("Churned");
  });
});

describe("selectable figures", () => {
  it("opens a KPI's records from anywhere on a ready card", async () => {
    const onSelect = vi.fn();
    const screen = await render(
      <AdminKpiCard
        label="Past due"
        metric={{ state: "ready", value: "4" }}
        onSelect={onSelect}
        selectLabel="List the past-due subscriptions"
      />,
    );
    const button = screen.getByRole("button", {
      name: "Past due — List the past-due subscriptions",
    });
    await expect.element(button).toBeVisible();
    // The heading stays a heading; the button's hit area covers the card.
    await expect
      .element(screen.getByRole("heading", { name: /Past due/ }))
      .toBeVisible();
    // A pointer on the value lands on the stretched button.
    const value = screen.getByText("4").element().getBoundingClientRect();
    const hit = document.elementFromPoint(
      value.left + value.width / 2,
      value.top + value.height / 2,
    );
    expect(hit).toBe(button.element());
    await button.click();
    expect(onSelect).toHaveBeenCalledOnce();
  });

  it("keeps a KPI inert until its figure is ready", async () => {
    const screen = await render(
      <AdminKpiCard
        label="Past due"
        metric={{ state: "loading" }}
        onSelect={() => undefined}
      />,
    );
    await expect.element(screen.getByRole("button")).not.toBeInTheDocument();
  });

  it("opens a donut segment from its legend entry with a semantic colour", async () => {
    const onSelect = vi.fn();
    const screen = await render(
      <AdminDonutChart
        centerLabel="subscriptions"
        data={{
          segments: [
            {
              color: "var(--color-danger)",
              label: "Cancelled",
              onSelect,
              selectLabel: "list cancelled subscriptions",
              series: 1,
              share: "25%",
              value: 2,
            },
            { label: "Active", series: 2, share: "75%", value: 6 },
          ],
          state: "ready",
          summary: "Cancelled 2, Active 6.",
        }}
        title="Subscription status distribution"
      />,
    );
    await screen
      .getByRole("button", {
        name: "Cancelled · 2 — list cancelled subscriptions",
      })
      .click();
    expect(onSelect).toHaveBeenCalledOnce();
    await expect.element(screen.getByText("8", { exact: true })).toBeVisible();
    expect(
      screen.container.querySelectorAll("[data-donut-select]"),
    ).toHaveLength(1);
  });
});

describe("admin reporting range", () => {
  it("reports presets and the custom choice separately", async () => {
    const onChange = vi.fn();
    const onSelectCustom = vi.fn();
    function Harness() {
      const [value, setValue] = useState<AdminReportingRange>("30d");
      return (
        <AdminRangeFilter
          onChange={(preset) => {
            onChange(preset);
            setValue(preset);
          }}
          onSelectCustom={() => {
            onSelectCustom();
            setValue("custom");
          }}
          value={value}
        />
      );
    }
    const screen = await render(<Harness />);
    const select = screen.getByLabelText("Reporting period");

    await select.selectOptions("7d");
    expect(onChange).toHaveBeenCalledWith("7d");
    await select.selectOptions("custom");
    expect(onSelectCustom).toHaveBeenCalledOnce();
    await expect.element(select).toHaveValue("custom");
  });
});
