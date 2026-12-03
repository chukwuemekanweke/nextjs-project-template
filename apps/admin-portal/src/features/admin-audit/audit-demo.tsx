"use client";

import { useState } from "react";
import { Badge, Dialog, KeyValueList } from "@template/ui-core";
import { formatAdminDateTime } from "@/components/admin-patterns";
import {
  DemoDataScope,
  SampleDataNotice,
} from "@/components/integration-status";
import { demoListPage } from "../admin-demo-shared/demo-list";
import {
  DEFAULT_AUDIT_DEMO_FILTERS,
  auditDemoActionOptions,
  auditDemoActorOptions,
  auditDemoEvents,
  filterDemoAuditEvents,
} from "./audit-demo-data";
import type { AuditAction, AuditEvent, AuditFilters } from "./audit-model";
import { AuditScreen } from "./audit-screen";

/**
 * Published audit history on synthetic events (CAF-FE-022 integrates the
 * admin audit read). Search, filters and paging work locally; "Details"
 * opens the event in a dialog; export stays disabled.
 */
export function AuditDemo() {
  const [filters, setFilters] = useState<AuditFilters>(
    DEFAULT_AUDIT_DEMO_FILTERS,
  );
  const [page, setPage] = useState(1);
  const [selected, setSelected] = useState<AuditEvent | null>(null);

  function act(action: AuditAction) {
    if (action.type !== "viewDetails") return;
    setSelected(
      auditDemoEvents.find((event) => event.id === action.eventId) ?? null,
    );
  }

  return (
    <DemoDataScope disclosure="Demonstration audit history — not real administrator activity">
      <AuditScreen
        actionOptions={{ options: auditDemoActionOptions, state: "ready" }}
        actorOptions={{ options: auditDemoActorOptions, state: "ready" }}
        exportAction={{
          reason: "Export is disabled for demonstration audit history.",
          state: "unavailable",
        }}
        filters={filters}
        model={demoListPage(filterDemoAuditEvents(filters), page)}
        onAction={act}
        onFiltersChange={(next) => {
          setFilters(next);
          setPage(1);
        }}
        onPageChange={setPage}
      />
      <Dialog
        description="Synthetic event for demonstration."
        onOpenChange={(open) => {
          if (!open) setSelected(null);
        }}
        open={selected !== null}
        title="Audit event"
      >
        {selected ? (
          <div className="grid gap-4">
            <SampleDataNotice>Demonstration audit event</SampleDataNotice>
            <KeyValueList
              items={[
                { label: "Event", value: selected.id },
                {
                  label: "When",
                  value: formatAdminDateTime(selected.atUtc) ?? selected.atUtc,
                },
                { label: "Actor", value: selected.actorName ?? "Not reported" },
                { label: "Action", value: selected.action },
                {
                  label: "Target",
                  value: [selected.resource, selected.resourceId]
                    .filter(Boolean)
                    .join(" · "),
                },
                {
                  label: "Outcome",
                  value: (
                    <Badge>
                      {selected.outcome.charAt(0).toUpperCase() +
                        selected.outcome.slice(1)}
                    </Badge>
                  ),
                },
                { label: "Reason", value: selected.reason ?? "Not reported" },
              ]}
            />
          </div>
        ) : null}
      </Dialog>
    </DemoDataScope>
  );
}
