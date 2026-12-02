"use client";

import { useId } from "react";
import {
  ADMIN_FILTERS_UNAVAILABLE,
  AdminChipSelect,
  AdminFilterBar,
  AdminListSearch,
  AdminRangeFilter,
  AdminUnavailableHint,
  type AdminOption,
  type AdminRangePreset,
} from "@/components/admin-patterns";
import {
  ADMIN_KYC_STATUSES,
  kycStatusBadge,
  parseAdminKycStatus,
  type AdminKycFilters,
} from "./kyc-model";

function parseStatusFilter(value: string): AdminKycFilters["status"] {
  return value === "any" ? "any" : parseAdminKycStatus(value);
}

function filtersChanged(current: AdminKycFilters, next: AdminKycFilters) {
  return (
    next.query !== current.query ||
    next.status !== current.status ||
    next.provider !== current.provider ||
    next.range !== current.range
  );
}

/** Search, status, provider and UTC period; inert without a handler. */
export function AdminKycFilterBar({
  filters,
  onFiltersChange,
  providerOptions,
}: Readonly<{
  filters: AdminKycFilters;
  onFiltersChange?: (filters: AdminKycFilters) => void;
  providerOptions?: readonly AdminOption[];
}>) {
  const id = useId();
  const hintId = `${id}-hint`;
  const inert = !onFiltersChange;
  const describedBy = inert ? hintId : undefined;

  function change(update: Partial<AdminKycFilters>) {
    const next = { ...filters, ...update };
    if (filtersChanged(filters, next)) {
      onFiltersChange?.(next);
    }
  }

  function changeRange(range: AdminRangePreset) {
    change({ range });
  }

  const reason = inert ? ADMIN_FILTERS_UNAVAILABLE : undefined;

  return (
    <div className="grid gap-2">
      <AdminFilterBar label="Verification filters">
        <AdminListSearch
          describedBy={describedBy}
          label="Search verifications"
          onChange={inert ? undefined : (query) => change({ query })}
          placeholder="Search user, email or provider reference"
          value={filters.query}
        />
        <AdminChipSelect
          disabledReason={reason}
          label="Status"
          onChange={(value) => change({ status: parseStatusFilter(value) })}
          options={[
            { label: "Any", value: "any" },
            ...ADMIN_KYC_STATUSES.map((status) => ({
              label: kycStatusBadge(status).label,
              value: status,
            })),
          ]}
          value={filters.status}
        />
        <AdminChipSelect
          disabledReason={
            reason ?? (providerOptions ? undefined : ADMIN_FILTERS_UNAVAILABLE)
          }
          label="Provider"
          onChange={(value) => change({ provider: value })}
          options={[{ label: "Any", value: "any" }, ...(providerOptions ?? [])]}
          value={filters.provider}
        />
        <AdminRangeFilter
          disabledReason={reason}
          label="Started"
          onChange={onFiltersChange ? changeRange : undefined}
          value={filters.range}
        />
      </AdminFilterBar>
      {inert ? (
        <AdminUnavailableHint id={hintId}>
          {ADMIN_FILTERS_UNAVAILABLE}
        </AdminUnavailableHint>
      ) : null}
    </div>
  );
}
