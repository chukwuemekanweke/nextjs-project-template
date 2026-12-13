import type { AdminListState } from "@/components/admin-patterns";

export const REFERENCE_DATA_CATEGORIES = [
  "countries",
  "languages",
  "currencies",
] as const;
export type ReferenceDataCategory = (typeof REFERENCE_DATA_CATEGORIES)[number];

export type ReferenceDataRow = Readonly<{
  id: string;
  code: string;
  /** Preview-only legacy field; the live country contract has no currency. */
  currency?: string | null;
  name: string;
  decimalPlaces?: number | null;
  dialCode?: string | null;
  flagUrl?: string | null;
  nativeName?: string | null;
  status?: string | null;
}>;

export type ReferenceDataModel = AdminListState<ReferenceDataRow>;

export type ReferenceDataFilters = Readonly<{ query: string }>;
