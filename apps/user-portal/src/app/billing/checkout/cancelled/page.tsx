import type { Metadata } from "next";
import { branding } from "@/config/env";
import { parsePaymentReturnPurchaseParameter } from "@/lib/payment-return";
import { PaymentReturn } from "../payment-return";

export const metadata: Metadata = { title: "Payment status" };

/**
 * Bachs `cancel_url` destination. Cancellation is shown only once the backend
 * confirms no payment was taken; a paid purchase still shows success.
 * The backend-appended purchaseId is a lookup key only; the owner-scoped
 * backend response remains authoritative.
 */
export default async function CheckoutCancelledPage({
  searchParams,
}: Readonly<{
  searchParams: Promise<{ purchaseId?: string | string[] }>;
}>) {
  const purchase = parsePaymentReturnPurchaseParameter(
    (await searchParams).purchaseId,
  );
  return (
    <section className="mx-auto w-full max-w-6xl py-2 sm:py-6">
      <PaymentReturn
        hint="cancelled"
        purchase={purchase}
        supportEmail={branding.supportEmail}
      />
    </section>
  );
}
