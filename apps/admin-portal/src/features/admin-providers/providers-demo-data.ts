import { demoProviders } from "../admin-demo-shared/demo-seed";
import type {
  AdminProvider,
  ProviderActionState,
  ProviderStatus,
} from "./providers-model";

/*
 * SAMPLE DATA for the published providers demo (`/providers`) until
 * CAF-FE-023 integrates provider operations. Providers are the shared
 * fictional identities that payment analytics also reports. No credentials
 * or configuration values exist here.
 */

export const DEMO_ACTIVE_PAYMENT_PROVIDER_ID = "demo-provider-demopay";

const serviceStatuses: Readonly<Record<string, ProviderStatus>> = {
  "demo-provider-demo-mail": "operational",
  "demo-provider-example-identity": "degraded",
  "demo-provider-sample-sms": "operational",
};

const TEST_UNAVAILABLE: ProviderActionState = {
  reason: "Connection tests are not sent from sample data.",
  state: "unavailable",
};
const CONFIGURE_UNAVAILABLE: ProviderActionState = {
  reason: "Configuration is not available for sample providers.",
  state: "unavailable",
};

/**
 * Sample providers with `activeProviderId` as the active payment provider:
 * it is operational, other payment providers are inactive and offer the
 * (simulated) "Make active" confirmation.
 */
export function providersDemoRows(
  activeProviderId: string = DEMO_ACTIVE_PAYMENT_PROVIDER_ID,
): AdminProvider[] {
  return demoProviders.map((provider) => {
    const isPayment = provider.category === "payment";
    const isActive = isPayment && provider.id === activeProviderId;
    const status: ProviderStatus = isPayment
      ? isActive
        ? "operational"
        : "inactive"
      : (serviceStatuses[provider.id] ?? "unknown");
    return {
      actions: {
        configure: CONFIGURE_UNAVAILABLE,
        deactivate: {
          reason: "Live deactivation is not available in the sample preview.",
          state: "unavailable",
        },
        makeActive:
          isPayment && !isActive
            ? {
                confirmation: {
                  confirmLabel: "Simulate switch",
                  description: `Demonstration only: ${provider.name} becomes the active sample payment provider on this page. No provider setting changes and no request is sent.`,
                  title: "Make a sample provider active?",
                },
                state: "available",
              }
            : {
                reason: isPayment
                  ? "Already the active sample provider."
                  : "Only payment providers can be active.",
                state: "unavailable",
              },
        test: TEST_UNAVAILABLE,
      },
      capabilities: provider.capabilities,
      category: provider.category,
      description: provider.description,
      id: provider.id,
      name: provider.name,
      status,
    };
  });
}

/** Sample provider status rows for the dashboard summary card. */
export function providersDemoStatusSummary(): readonly Readonly<{
  id: string;
  name: string;
  status: ProviderStatus;
}>[] {
  return providersDemoRows()
    .filter((provider) => provider.category === "payment")
    .map(({ id, name, status }) => ({ id, name, status }));
}
