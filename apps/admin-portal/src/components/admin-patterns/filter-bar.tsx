"use client";

import {
  CalendarIcon,
  ChevronDownIcon,
  FormField,
  SearchInput,
  cn,
} from "@template/ui-core";
import { useId, type ReactNode } from "react";
import { ADMIN_FILTERS_UNAVAILABLE } from "./admin-values";
import {
  ADMIN_RANGE_PRESETS,
  adminRangePresetLabels,
  formatUtcRange,
  parseAdminRangePreset,
  type AdminRangePreset,
  type AdminReportingRange,
  type UtcDateRange,
} from "./utc-range";

/*
 * Filter patterns. Filters are controlled: the page owns the value (URL
 * search params or state) and passes an explicit callback. A filter without
 * a live data source is rendered disabled with its reason (announced, and
 * shown as a tooltip), never as a control that appears to change figures.
 */

/** Row of filter controls (reference toolbar above tables and charts). */
export function AdminFilterBar({
  children,
  className,
  label,
}: Readonly<{ children: ReactNode; className?: string; label: string }>) {
  return (
    <div
      aria-label={label}
      className={cn("flex flex-wrap items-center gap-3", className)}
      role="group"
    >
      {children}
    </div>
  );
}

export type AdminChipOption = Readonly<{
  label: string;
  value: string;
  disabled?: boolean;
}>;

/**
 * Compact filter button (reference "Interval: Day ⌄" and the calendar
 * "27 Oct – 25 Nov 2026 (UTC) ⌄"): a native select covers the chip, so
 * keyboard, screen readers and phones get the platform picker, while the
 * chip shows `display` (defaults to the selected option's label). The label
 * is visible as a prefix unless `hideLabel` (then it is only announced).
 */
export function AdminChipSelect({
  className,
  disabledReason,
  display,
  hideLabel = false,
  icon,
  label,
  onChange,
  options,
  placeholder = "Select",
  value,
}: Readonly<{
  className?: string;
  /** Why the chip is inert; announced and shown as a tooltip. */
  disabledReason?: string;
  display?: ReactNode;
  hideLabel?: boolean;
  icon?: ReactNode;
  label: string;
  /** Omit to render the chip inert. */
  onChange?: (value: string) => void;
  options: readonly AdminChipOption[];
  placeholder?: string;
  value: string;
}>) {
  const id = useId();
  const reasonId = `${id}-reason`;
  const inert = !onChange || Boolean(disabledReason);
  const reason = inert ? (disabledReason ?? ADMIN_FILTERS_UNAVAILABLE) : null;
  const selected = options.find((option) => option.value === value);

  return (
    <div
      className={cn(
        "border-border-strong bg-surface text-label text-fg focus-within:outline-focus relative inline-flex min-h-[38px] max-w-full items-center gap-2 rounded-md border px-3 font-medium focus-within:outline-2 focus-within:outline-offset-2",
        inert ? "text-fg-muted cursor-not-allowed" : "hover:bg-hover",
        className,
      )}
      data-filter-chip=""
      title={reason ?? undefined}
    >
      {icon ? (
        <span aria-hidden="true" className="text-fg-muted [&_svg]:size-icon-xs">
          {icon}
        </span>
      ) : null}
      <label
        className={cn("font-normal whitespace-nowrap", hideLabel && "sr-only")}
        htmlFor={id}
      >
        {label}
        {hideLabel ? null : ":"}
      </label>
      <span className="min-w-0 truncate" data-chip-value="">
        {display ?? selected?.label ?? placeholder}
      </span>
      <ChevronDownIcon className="text-fg-muted shrink-0" size="xs" />
      <select
        aria-describedby={reason ? reasonId : undefined}
        className="absolute inset-0 size-full cursor-pointer appearance-none opacity-0 disabled:cursor-not-allowed"
        disabled={inert}
        id={id}
        onChange={(event) => {
          const next = options.find(
            (option) => option.value === event.target.value,
          );
          if (next && next.value !== value) onChange?.(next.value);
        }}
        value={selected ? value : ""}
      >
        {selected ? null : (
          <option disabled value="">
            {placeholder}
          </option>
        )}
        {options.map((option) => (
          <option
            disabled={option.disabled}
            key={option.value}
            value={option.value}
          >
            {option.label}
          </option>
        ))}
      </select>
      {reason ? (
        <span className="sr-only" id={reasonId}>
          {reason}
        </span>
      ) : null}
    </div>
  );
}

/**
 * Reporting-period chip (reference calendar button "27 Oct – 25 Nov 2026
 * (UTC)"). Shows the resolved UTC range when known, otherwise the preset.
 * Without `onChange`, or with `disabled`, it is inert and `disabledReason`
 * explains why. `onSelectCustom` adds "Custom range"; the page then owns
 * the explicit UTC dates (see `isValidUtcDateRange`).
 */
export function AdminRangeFilter({
  disabled = false,
  disabledReason,
  label = "Reporting period",
  onChange,
  onSelectCustom,
  range,
  value,
}: Readonly<{
  disabled?: boolean;
  disabledReason?: string;
  label?: string;
  onChange?: (preset: AdminRangePreset) => void;
  onSelectCustom?: () => void;
  /** The UTC days the shown figures cover, when a source reports them. */
  range?: UtcDateRange;
  value: AdminReportingRange;
}>) {
  const inert = disabled || !onChange;
  const offersCustom = Boolean(onSelectCustom) || value === "custom";
  const options: AdminChipOption[] = [
    ...ADMIN_RANGE_PRESETS.map((preset) => ({
      label: `${adminRangePresetLabels[preset]} (UTC)`,
      value: preset,
    })),
    ...(offersCustom
      ? [
          {
            disabled: !onSelectCustom,
            label: "Custom range (UTC)",
            value: "custom",
          },
        ]
      : []),
  ];

  function selectRange(next: string) {
    if (next === "custom") {
      onSelectCustom?.();
      return;
    }
    const preset = parseAdminRangePreset(next);
    if (preset) onChange?.(preset);
  }

  return (
    <AdminChipSelect
      disabledReason={
        inert ? (disabledReason ?? ADMIN_FILTERS_UNAVAILABLE) : undefined
      }
      display={
        range
          ? formatUtcRange(range)
          : value === "custom"
            ? "Custom range (UTC)"
            : `${adminRangePresetLabels[value]} (UTC)`
      }
      hideLabel
      icon={<CalendarIcon />}
      label={label}
      onChange={inert ? undefined : selectRange}
      options={options}
      value={value}
    />
  );
}

/**
 * Labelled search filter. Controlled; without `onChange` it is inert and
 * `disabledReason` is shown and linked with `aria-describedby`. `hideLabel`
 * keeps the label for assistive technology only (reference table search).
 */
export function AdminSearchFilter({
  className,
  disabledReason = ADMIN_FILTERS_UNAVAILABLE,
  hideLabel = false,
  label = "Search",
  onChange,
  placeholder,
  value,
}: Readonly<{
  className?: string;
  disabledReason?: string;
  hideLabel?: boolean;
  label?: string;
  onChange?: (value: string) => void;
  placeholder: string;
  value: string;
}>) {
  const id = useId();
  const hintId = `${id}-hint`;
  const inert = !onChange;
  return (
    <FormField
      className={cn(
        "min-w-[200px] flex-[2_1_240px]",
        hideLabel && "[&>label]:sr-only",
        className,
      )}
      descriptionId={inert ? hintId : undefined}
      hint={inert ? disabledReason : undefined}
      inputId={id}
      label={label}
    >
      <SearchInput
        aria-describedby={inert ? hintId : undefined}
        className="md:max-w-none"
        disabled={inert}
        id={id}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </FormField>
  );
}

/**
 * Reference list-toolbar search (`.search`, at most 320px): the label is
 * announced but not drawn, like the reference placeholder-only field.
 * Inert without `onChange`; `describedBy` links the visible reason.
 */
export function AdminListSearch({
  describedBy,
  label,
  maxLength,
  onChange,
  placeholder,
  value,
}: Readonly<{
  describedBy?: string;
  label: string;
  maxLength?: number;
  onChange?: (value: string) => void;
  placeholder: string;
  value: string;
}>) {
  const id = useId();
  return (
    <div className="min-w-[200px] flex-[1_1_240px] md:max-w-[320px]">
      <label className="sr-only" htmlFor={id}>
        {label}
      </label>
      <SearchInput
        aria-describedby={describedBy}
        className="md:max-w-none"
        disabled={!onChange}
        id={id}
        maxLength={maxLength}
        onChange={(event) => onChange?.(event.target.value)}
        placeholder={placeholder}
        value={value}
      />
    </div>
  );
}
