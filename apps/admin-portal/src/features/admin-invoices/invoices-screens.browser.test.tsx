import {
  DashboardShell,
  DashboardSidebar,
  DashboardSidebarNav,
  DashboardTopbar,
} from "@template/dashboard-ui";
import type { ReactNode } from "react";
import { afterEach, describe, expect, it } from "vitest";
import { cdp, page } from "vitest/browser";
import { render } from "vitest-browser-react";
import { InvoiceDetailScreen } from "./invoice-detail";
import { InvoiceReceiptScreen } from "./invoice-receipt";
import { InvoicesScreen } from "./invoices-list";
import {
  SAMPLE_DOCUMENT_WATERMARK,
  fixtureInvoiceDetail,
  fixtureInvoiceSummary,
  invoiceDetailPreviews,
  invoiceListPreviews,
  receiptPreviews,
} from "./invoices-preview.fixtures";
import { DEFAULT_INVOICE_FILTERS } from "./invoices-url";

/*
 * Isolated browser harness for every admin invoice and receipt state
 * (FE-UI-016 renders the same previews), composed inside the dashboard
 * shell and checked on desktop and phone and in print.
 */

const nav = [{ items: [{ href: "/", label: "Dashboard" }] }];

function Page({ children }: Readonly<{ children: ReactNode }>) {
  return (
    <DashboardShell
      sidebar={
        <DashboardSidebar brand={<span>Template</span>}>
          <DashboardSidebarNav activeHref="/" ariaLabel="Main" groups={nav} />
        </DashboardSidebar>
      }
      topbar={<DashboardTopbar brand={<span>Template</span>} />}
    >
      {children}
    </DashboardShell>
  );
}

const screens: [string, ReactNode][] = [
  ...Object.entries(invoiceListPreviews).map(
    ([name, state]): [string, ReactNode] => [
      `list ${name}`,
      <InvoicesScreen
        key={name}
        state={state}
        summary={fixtureInvoiceSummary}
      />,
    ],
  ),
  [
    "list live filters with Load More",
    <InvoicesScreen
      filters={DEFAULT_INVOICE_FILTERS}
      hasNextPage
      key="live"
      onFiltersChange={() => undefined}
      onLoadMore={() => undefined}
      state={invoiceListPreviews.ready!}
      summary={fixtureInvoiceSummary}
    />,
  ],
  ...Object.entries(invoiceDetailPreviews).map(
    ([name, state]): [string, ReactNode] => [
      `detail ${name}`,
      <InvoiceDetailScreen brandName="Template" key={name} state={state} />,
    ],
  ),
  ...Object.entries(receiptPreviews).map(
    ([name, state]): [string, ReactNode] => [
      `receipt ${name}`,
      <InvoiceReceiptScreen brandName="Template" key={name} state={state} />,
    ],
  ),
];

type MediaSession = {
  send(
    method: "Emulation.setEmulatedMedia",
    params: { media: string },
  ): Promise<unknown>;
};
const emulateMedia = (media: "print" | "") =>
  (cdp() as unknown as MediaSession).send("Emulation.setEmulatedMedia", {
    media,
  });

afterEach(async () => {
  await emulateMedia("");
  await page.viewport(1440, 900);
  document.documentElement.classList.remove("dark");
});

describe.each([
  ["desktop light", 1440, false],
  ["phone dark", 390, true],
] as const)("%s", (_, width, dark) => {
  it.each(screens)(
    "renders %s without horizontal overflow",
    async (_, node) => {
      await page.viewport(width, 844);
      if (dark) document.documentElement.classList.add("dark");
      await render(<Page>{node}</Page>);
      expect(document.documentElement.scrollWidth).toBe(width);
    },
  );
});

it("prints only the invoice document, light, in the dark theme", async () => {
  document.documentElement.classList.add("dark");
  const lines = Array.from({ length: 40 }, (_, index) => ({
    description: `Fixture line item ${index + 1}`,
    discount: 0,
    quantity: 1,
    sequence: index + 1,
    subtotal: 1_000,
    taxAmount: 75,
    taxCode: "VAT",
    taxPolicyType: "ExplicitRate",
    taxRate: 7.5,
    total: 1_075,
    unitAmount: 1_000,
  }));
  await render(
    <Page>
      <InvoiceDetailScreen
        backHref="/invoices"
        brandName="Template"
        state={{ record: fixtureInvoiceDetail({ lines }), state: "ready" }}
      />
    </Page>,
  );
  await emulateMedia("print");

  // Rendered on paper: laid out and not clipped (the sr-only skip link is).
  const visible = (element: Element) =>
    element.getClientRects().length > 0 &&
    getComputedStyle(element).clipPath === "none";
  // Polled: the stylesheet can update after the first render.
  await expect
    .poll(() =>
      Array.from(document.querySelectorAll("button, a, nav, aside, h1")).filter(
        visible,
      ),
    )
    .toEqual([]);
  const sheet = document.querySelector("[data-print-paper]")!;
  expect(getComputedStyle(sheet).backgroundColor).toBe("rgb(255, 255, 255)");
  expect(getComputedStyle(document.querySelector("thead")!).display).toBe(
    "table-header-group",
  );
  expect(document.querySelectorAll("tbody tr")).toHaveLength(40);
});

const printedWatermark = async () => {
  await emulateMedia("print");
  const mark = document.querySelector("[data-document-watermark]");
  return mark && mark.getClientRects().length > 0 ? mark.textContent : null;
};

it("prints an authoritative issued invoice without a watermark", async () => {
  await render(
    <Page>
      <InvoiceDetailScreen
        brandName="Template"
        state={invoiceDetailPreviews.paid!}
      />
    </Page>,
  );
  expect(await printedWatermark()).toBeNull();
});

it("prints a draft as a draft", async () => {
  await render(
    <Page>
      <InvoiceDetailScreen
        brandName="Template"
        state={invoiceDetailPreviews.draft!}
      />
    </Page>,
  );
  expect(await printedWatermark()).toContain("DRAFT — NOT AN ISSUED INVOICE");
  expect(document.querySelector("[data-print-paper]")?.textContent).toContain(
    "Draft invoice",
  );
});

it("keeps the sample watermark on isolated receipt previews in print", async () => {
  await render(
    <Page>
      <InvoiceReceiptScreen
        brandName="Template"
        state={receiptPreviews.invoiceLinked!}
        watermark={SAMPLE_DOCUMENT_WATERMARK}
      />
    </Page>,
  );
  expect(await printedWatermark()).toContain(SAMPLE_DOCUMENT_WATERMARK);
});
