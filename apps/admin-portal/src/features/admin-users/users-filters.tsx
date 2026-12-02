"use client";

import { Button } from "@template/ui-core";
import { useId } from "react";
import {
  ADMIN_FILTERS_UNAVAILABLE,
  AdminChipSelect,
  AdminFilterBar,
  AdminListSearch,
  AdminUnavailableHint,
  type AdminOption,
} from "@/components/admin-patterns";
import {
  ADMIN_KYC_STATUSES,
  kycStatusBadge,
} from "@/features/admin-kyc/kyc-model";
import {
  ADMIN_ACCOUNT_STATUSES,
  ADMIN_USER_SORTS,
  DEFAULT_ADMIN_USER_FILTERS,
  accountStatusBadge,
  adminUserSortLabels,
  hasActiveUserFilters,
  nextUserFilters,
  type AdminUserFilters,
} from "./users-model";

const statusOptions: readonly AdminOption[] = ADMIN_ACCOUNT_STATUSES.map(
  (status) => ({ label: accountStatusBadge(status).label, value: status }),
);

const kycOptions: readonly AdminOption[] = ADMIN_KYC_STATUSES.map((status) => ({
  label: kycStatusBadge(status).label,
  value: status,
}));

/** Reference filter chip ("Status: Any"); "any" is the all choice. */
function FilterChip({
  disabledReason,
  label,
  onChange,
  options,
  value,
}: Readonly<{
  disabledReason?: string;
  label: string;
  onChange?: (value: string) => void;
  options: readonly AdminOption[];
  value: string;
}>) {
  return (
    <AdminChipSelect
      disabledReason={disabledReason}
      label={label}
      onChange={onChange}
      options={[{ label: "Any", value: "any" }, ...options]}
      value={value}
    />
  );
}

function parseStatusFilter(value: string): AdminUserFilters["status"] {
  return ADMIN_ACCOUNT_STATUSES.find((status) => status === value) ?? "any";
}

function parseKycFilter(value: string): AdminUserFilters["kyc"] {
  return ADMIN_KYC_STATUSES.find((status) => status === value) ?? "any";
}

/**
 * Search, the five reference filter menus and sort. Controlled: changes go
 * to `onFiltersChange`; without it every control is inert and explained.
 * Role and plan options are backend-owned; without them those menus stay
 * inert even when the others are wired.
 */
export function AdminUserFilterBar({
  filters,
  onFiltersChange,
  planOptions,
  roleOptions,
  supportsKyc = true,
  supportsSort = true,
}: Readonly<{
  filters: AdminUserFilters;
  onFiltersChange?: (filters: AdminUserFilters) => void;
  planOptions?: readonly AdminOption[];
  roleOptions?: readonly AdminOption[];
  supportsKyc?: boolean;
  supportsSort?: boolean;
}>) {
  const id = useId();
  const hintId = `${id}-hint`;
  const inert = !onFiltersChange;
  const describedBy = inert ? hintId : undefined;

  function change<Key extends keyof AdminUserFilters>(
    key: Key,
    value: AdminUserFilters[Key],
  ) {
    const next = nextUserFilters(filters, key, value);
    if (next) {
      onFiltersChange?.(next);
    }
  }

  function clearFilters() {
    onFiltersChange?.({ ...DEFAULT_ADMIN_USER_FILTERS, sort: filters.sort });
  }

  function changeSort(value: string) {
    const sort = ADMIN_USER_SORTS.find((option) => option === value);
    if (sort) {
      change("sort", sort);
    }
  }

  // Inert chips carry their reason (tooltip and description); the line
  // below repeats it once for sighted users.
  const reason = inert ? ADMIN_FILTERS_UNAVAILABLE : undefined;
  const optionsReason = (available: boolean) =>
    reason ?? (available ? undefined : ADMIN_FILTERS_UNAVAILABLE);

  return (
    <div className="grid gap-2">
      <AdminFilterBar label="User filters">
        <AdminListSearch
          describedBy={describedBy}
          label="Search users"
          onChange={inert ? undefined : (query) => change("query", query)}
          placeholder="Search name, email or ID"
          value={filters.query}
        />
        <FilterChip
          disabledReason={optionsReason(true)}
          label="Status"
          onChange={(value) => change("status", parseStatusFilter(value))}
          options={statusOptions}
          value={filters.status}
        />
        <FilterChip
          disabledReason={optionsReason(supportsKyc)}
          label="KYC"
          onChange={(value) => change("kyc", parseKycFilter(value))}
          options={kycOptions}
          value={filters.kyc}
        />
        <FilterChip
          disabledReason={optionsReason(Boolean(roleOptions))}
          label="Role"
          onChange={(value) => change("role", value)}
          options={roleOptions ?? []}
          value={filters.role}
        />
        <FilterChip
          disabledReason={optionsReason(Boolean(planOptions))}
          label="Plan"
          onChange={(value) => change("plan", value)}
          options={planOptions ?? []}
          value={filters.plan}
        />
        <AdminChipSelect
          disabledReason={optionsReason(supportsSort)}
          label="Sort"
          onChange={changeSort}
          options={ADMIN_USER_SORTS.map((sort) => ({
            label: adminUserSortLabels[sort],
            value: sort,
          }))}
          value={filters.sort}
        />
        {onFiltersChange && hasActiveUserFilters(filters) ? (
          <Button onClick={clearFilters} size="sm" variant="ghost">
            Clear filters
          </Button>
        ) : null}
      </AdminFilterBar>
      {inert ? (
        <AdminUnavailableHint id={hintId}>
          {ADMIN_FILTERS_UNAVAILABLE}
        </AdminUnavailableHint>
      ) : null}
    </div>
  );
}
