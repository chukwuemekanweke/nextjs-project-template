import type { Metadata } from "next";
import { branding } from "@/config/env";
import { parsePaymentReturnPurchaseParameter } from "@/lib/payment-return";
import { PaymentReturn } from "../payment-return";

export const metadata: Metadata = { title: "Payment status" };

/**
 * Hint-free provider return for integrations with a single return URL. A
 * validated purchaseId selects the owner-scoped backend purchase; browser
 * checkout state is only a fallback when the parameter is absent.
 */
export default async function CheckoutReturnPage({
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
        hint={undefined}
        purchase={purchase}
        supportEmail={branding.supportEmail}
      />
    </section>
  );
}
