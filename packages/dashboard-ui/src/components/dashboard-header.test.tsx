import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DashboardHeader } from "./dashboard-header";

describe("DashboardHeader", () => {
  it("renders a plain title row without an adornment", () => {
    const markup = renderToStaticMarkup(
      <DashboardHeader description="Body" title="Payments" />,
    );
    expect(markup).toContain(
      '<h1 class="text-h1 text-fg break-words">Payments</h1>',
    );
    expect(markup).not.toContain("data-adornment");
  });

  it("places a title adornment inline right after the h1", () => {
    const markup = renderToStaticMarkup(
      <DashboardHeader
        title="Payment analytics"
        titleAdornment={<span data-adornment="">i</span>}
      />,
    );
    expect(markup.match(/<h1/g)).toHaveLength(1);
    expect(markup).toMatch(
      /<h1[^>]*>Payment analytics<\/h1><span data-adornment="">i<\/span>/,
    );
  });
});
