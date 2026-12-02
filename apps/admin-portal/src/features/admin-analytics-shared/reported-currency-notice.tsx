/**
 * Warns while a different currency is requested (and still loading) that
 * the figures on screen are in the reported currency, so stale amounts are
 * never read as the newly selected currency. Silent otherwise: the currency
 * chip and chart context already name the reported currency.
 */
export function ReportedCurrencyNotice({
  reportedCurrencyCode,
  requestedCurrencyCode,
}: Readonly<{
  reportedCurrencyCode: string;
  requestedCurrencyCode: string;
}>) {
  const requested = requestedCurrencyCode.trim().toUpperCase();
  const stale = requested !== "" && requested !== reportedCurrencyCode;
  return (
    <p className={stale ? "text-small text-warning" : "sr-only"} role="status">
      {stale
        ? `Showing figures reported in ${reportedCurrencyCode}. ${requested} figures have not loaded yet.`
        : `Amounts are reported in ${reportedCurrencyCode}.`}
    </p>
  );
}
