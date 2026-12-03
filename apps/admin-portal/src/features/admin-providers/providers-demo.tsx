"use client";

import { useMemo, useState } from "react";
import {
  DemoDataScope,
  SimulatedActionNotice,
} from "@/components/integration-status";
import { demoListPage, matchesDemoQuery } from "../admin-demo-shared/demo-list";
import {
  DEMO_ACTIVE_PAYMENT_PROVIDER_ID,
  providersDemoRows,
} from "./providers-demo-data";
import type { ProviderAction, ProviderFilters } from "./providers-model";
import { ProvidersScreen } from "./providers-screen";

/**
 * Published providers page on sample data (CAF-FE-023 integrates real
 * operations). "Make active" opens its confirmation and, when confirmed,
 * only switches the active sample provider in local state; configuration
 * and connection tests stay unavailable. Nothing is sent to the backend.
 */
export function ProvidersDemo() {
  const [filters, setFilters] = useState<ProviderFilters>({ query: "" });
  const [activeId, setActiveId] = useState(DEMO_ACTIVE_PAYMENT_PROVIDER_ID);
  const [notice, setNotice] = useState<string | null>(null);

  const model = useMemo(() => {
    const rows = providersDemoRows(activeId).filter((provider) =>
      matchesDemoQuery(
        filters.query,
        provider.name,
        provider.description,
        ...provider.capabilities,
      ),
    );
    return demoListPage(rows, 1, Math.max(rows.length, 1));
  }, [activeId, filters.query]);

  function simulate(action: ProviderAction) {
    if (action.type !== "makeActive") return;
    const provider = providersDemoRows(activeId).find(
      (row) => row.id === action.providerId,
    );
    if (!provider) return;
    setActiveId(provider.id);
    setNotice(
      `${provider.name} is now the active sample provider for demonstration. No real provider setting was changed.`,
    );
  }

  return (
    <DemoDataScope disclosure="Sample provider statuses — not live monitoring">
      <ProvidersScreen
        filters={filters}
        model={model}
        notice={
          notice ? (
            <SimulatedActionNotice onDismiss={() => setNotice(null)}>
              {notice}
            </SimulatedActionNotice>
          ) : null
        }
        onAction={simulate}
        onFiltersChange={setFilters}
      />
    </DemoDataScope>
  );
}
