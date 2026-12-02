import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { ChartFrame } from "./chart-frame";

const plot = <svg data-plot="" />;

describe("ChartFrame", () => {
  it("hides a decorative plot and keeps the text summary", () => {
    const html = renderToStaticMarkup(
      <ChartFrame summary="Users rose." title="Users">
        {plot}
      </ChartFrame>,
    );
    expect(html).toContain(
      '<figcaption class="sr-only">Users rose.</figcaption>',
    );
    expect(html).toMatch(/<div aria-hidden="true"[^>]*><svg data-plot=""/);
  });

  it("exposes a plot that holds its own accessible controls", () => {
    const html = renderToStaticMarkup(
      <ChartFrame decorativePlot={false} summary="Users rose." title="Users">
        {plot}
      </ChartFrame>,
    );
    expect(html).not.toContain("aria-hidden");
    expect(html).toContain("<svg data-plot=");
  });
});
