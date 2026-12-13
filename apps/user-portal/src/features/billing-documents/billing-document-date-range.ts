const CALENDAR_DATE = /^\d{4}-\d{2}-\d{2}$/;

function validCalendarDate(value: string): boolean {
  if (!CALENDAR_DATE.test(value)) return false;
  const date = new Date(`${value}T00:00:00Z`);
  return (
    Number.isFinite(date.valueOf()) && date.toISOString().slice(0, 10) === value
  );
}

export type DocumentDateRange = Readonly<{
  issuedFromUtc?: string;
  issuedToUtc?: string;
  error?: string;
}>;

/** Validates URL calendar dates and converts the inclusive end day to UTC-exclusive. */
export function parseDocumentDateRange(
  from: string | null,
  to: string | null,
): DocumentDateRange {
  if (from && !validCalendarDate(from)) {
    return { error: "The start date is not a valid calendar date." };
  }
  if (to && !validCalendarDate(to)) {
    return { error: "The end date is not a valid calendar date." };
  }
  if (from && to && from > to) {
    return { error: "The start date must be on or before the end date." };
  }
  const end = to ? new Date(`${to}T00:00:00Z`) : undefined;
  end?.setUTCDate(end.getUTCDate() + 1);
  return {
    issuedFromUtc: from ? `${from}T00:00:00Z` : undefined,
    issuedToUtc: end?.toISOString(),
  };
}
