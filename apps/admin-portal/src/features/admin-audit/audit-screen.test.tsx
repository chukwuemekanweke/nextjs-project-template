import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it } from "vitest";
import { DEFAULT_AUDIT_FILTERS } from "./audit-model";
import { auditPreview } from "./audit-preview.fixtures";
import { AuditScreen } from "./audit-screen";

const noop = () => undefined;
const unavailableExport = {
  reason: "Export is not available yet.",
  state: "unavailable",
} as const;

describe("AuditScreen", () => {
  it("renders backend records without inventing missing values", () => {
    const markup = renderToStaticMarkup(
      <AuditScreen
        exportAction={unavailableExport}
        filters={DEFAULT_AUDIT_FILTERS}
        model={auditPreview}
      />,
    );
    expect(markup).toContain("Audit history");
    expect(markup).toContain("Ada Fixture");
    expect(markup).toContain("Account locked");
    expect(markup).toContain("Grace Fixture");
    // A global target is labelled; a tenant-scoped one is not.
    expect(markup).toContain("User · Global");
    // A missing reason and target name are not fabricated.
    expect(markup).toContain("Not recorded");
    expect(markup).toContain("0f0e0d0c-0000-4000-8000-000000000014");
    // There is no outcome column: the journal records successful actions only.
    expect(markup).not.toContain("Outcome");
  });

  it("shows an unfamiliar action and target type verbatim", () => {
    const markup = renderToStaticMarkup(
      <AuditScreen
        exportAction={unavailableExport}
        filters={DEFAULT_AUDIT_FILTERS}
        model={auditPreview}
      />,
    );
    expect(markup).toMatch(/title="Unrecognized action"[^>]*>users\.archived</);
    expect(markup).toContain("Workspace");
  });

  it("keeps export unavailable with its reason even with a handler", () => {
    const markup = renderToStaticMarkup(
      <AuditScreen
        exportAction={unavailableExport}
        filters={DEFAULT_AUDIT_FILTERS}
        model={auditPreview}
        onAction={noop}
      />,
    );
    expect(markup).toMatch(/<button[^>]*disabled=""[^>]*>.*Export CSV/);
    expect(markup).toContain("Export is not available yet.");
  });

  it("offers backend catalog actions and target types as filters", () => {
    const markup = renderToStaticMarkup(
      <AuditScreen
        exportAction={unavailableExport}
        filters={{ ...DEFAULT_AUDIT_FILTERS, action: "users.roles.assigned" }}
        model={auditPreview}
        onFiltersChange={noop}
      />,
    );
    expect(markup).toMatch(
      /<option value="users.roles.assigned" selected="">Role assigned/,
    );
    expect(markup).toContain(
      '<option value="subscriptions.purchase-fulfillment-retry-requested">',
    );
    expect(markup).toMatch(/<option value="SubscriptionPlan">Plan/);
    expect(markup).toContain("Clear filters");
  });

  it("distinguishes an empty period from no matches", () => {
    const empty = {
      page: 1,
      pageSize: 20,
      rows: [],
      state: "ready",
      totalItems: 0,
      totalPages: 0,
    } as const;
    expect(
      renderToStaticMarkup(
        <AuditScreen
          exportAction={unavailableExport}
          filters={DEFAULT_AUDIT_FILTERS}
          model={empty}
        />,
      ),
    ).toContain("No audit records yet");
    expect(
      renderToStaticMarkup(
        <AuditScreen
          exportAction={unavailableExport}
          filters={{ ...DEFAULT_AUDIT_FILTERS, action: "users.locked" }}
          model={empty}
        />,
      ),
    ).toContain("No matching audit records");
  });

  it("explains filters that cannot be sent", () => {
    const markup = renderToStaticMarkup(
      <AuditScreen
        errors={{ actorUserId: "Administrator ID must be a non-empty GUID." }}
        exportAction={unavailableExport}
        filters={{ ...DEFAULT_AUDIT_FILTERS, actorUserId: "nope" }}
        model={{
          reason: "Fix the filters above to load audit records.",
          state: "unavailable",
        }}
        onFiltersChange={noop}
      />,
    );
    expect(markup).toContain("Fix these filters to load audit records");
    expect(markup).toContain(
      "Administrator ID: Administrator ID must be a non-empty GUID.",
    );
    expect(markup).toContain('aria-invalid="true"');
    expect(markup).toContain('aria-expanded="true"');
  });

  it("renders error and forbidden states without records", () => {
    expect(
      renderToStaticMarkup(
        <AuditScreen
          exportAction={unavailableExport}
          filters={DEFAULT_AUDIT_FILTERS}
          model={{ message: "Audit read failed.", state: "error" }}
        />,
      ),
    ).toContain("Audit read failed.");
    const forbidden = renderToStaticMarkup(
      <AuditScreen
        exportAction={unavailableExport}
        filters={DEFAULT_AUDIT_FILTERS}
        model={{ permission: "audit.read", state: "forbidden" }}
      />,
    );
    expect(forbidden).toContain("audit.read");
    expect(forbidden).not.toContain("Audit events");
  });
});
